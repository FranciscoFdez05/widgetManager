/**
 * Widget de monitor del sistema: CPU, memoria y disco, en cinco modelos:
 * barras con el detalle en bytes, anillos con el porcentaje, compacto
 * (solo porcentajes grandes), grafica (historial de CPU y RAM; el disco
 * apenas cambia y aplanaria la grafica) y medidores semicirculares.
 *
 * Lee /proc directamente (ficheros virtuales que se generan al instante en
 * memoria, por lo que la lectura sincrona no bloquea la shell) y el espacio
 * de disco con Gio de forma asincrona, porque la ruta puede ser un montaje
 * de red que tarde en responder.
 *
 * Temperatura, red y GPU son filas opcionales que se activan en la
 * configuracion del widget.
 */

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import {formatRate, formatTemperature, networkRate, parseNetDev} from '../core/dockInfoModel.js';
import {_, N_} from '../core/i18n.js';
import {cpuUsage, formatBytes, parseCpuTimes, parseMeminfo} from '../core/systemParsers.js';
import {makeBox} from '../shell/compat.js';
import {pushSample} from '../core/widgetGraphics.js';
import {DiskUsageReader} from '../shell/diskUsage.js';
import {createDrawingArea, drawGauge, drawLineChart, drawRing} from '../shell/drawing.js';
import {isCancelledError} from '../shell/httpClient.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {findCpuTemperature, findGpuUsage, readTextFile} from '../shell/sensors.js';
import {BaseWidget} from './baseWidget.js';

const MIN_INTERVAL_SECONDS = 1;
const RING_LINE_RATIO = 0.12;
const GAUGE_LINE_RATIO = 0.22;
// Mas fino que el anillo normal: el texto va dentro y necesita hueco.
const STACKED_RING_LINE_RATIO = 0.08;
// Muestras de la grafica: con el intervalo por defecto (2 s), dos minutos.
const GRAPH_SAMPLES = 60;
// La RAM va en el color del texto para distinguirla de la CPU (acento).
const GRAPH_SERIES = Object.freeze(['cpu', 'memory']);
/** Filas siempre visibles y opcionales, con la opcion que las activa. */
const METRICS = Object.freeze([
    ['cpu', 'CPU', null],
    ['memory', 'RAM', null],
    ['disk', N_('Disco'), null],
    ['temperature', N_('Temp.'), 'showTemperature'],
    ['network', N_('Red'), 'showNetwork'],
    ['gpu', 'GPU', 'showGpu'],
]);
// La barra de temperatura se llena a 100 grados, donde las CPU se frenan.
const MAX_TEMPERATURE = 100;
// La red no tiene un maximo conocido: la barra es relativa al pico visto,
// con un suelo para que el trafico de fondo no la llene.
const MIN_NETWORK_PEAK = 256 * 1024;

/**
 * @param {number} fraction
 * @returns {string} Porcentaje redondeado, por ejemplo `63 %`.
 */
function formatPercent(fraction) {
    return `${Math.round(Math.min(Math.max(fraction, 0), 1) * 100)} %`;
}

export class SystemWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        if (this.variant === 'graph')
            return this._buildGraph();
        const isBars = this.variant !== 'rings' && this.variant !== 'compact';
        const isStacked = this.variant === 'stackedRings';
        const box = makeBox(isBars, {
            style_class: isBars && !isStacked ? 'wm-system' : 'wm-system wm-system-columns',
            x_expand: true,
            y_expand: true,
            y_align: isBars && !isStacked ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL,
        });
        const build = {
            rings: (parent, title) => this._buildRing(parent, title),
            stackedRings: (parent, title) => this._buildInnerRing(parent, title),
            compact: (parent, title) => this._buildFigure(parent, title),
            gauges: (parent, title) => this._buildGauge(parent, title),
        }[this.variant] ?? ((parent, title) => this._buildRow(parent, title));
        this._rows = Object.fromEntries(this._visibleMetrics().map(([key, title]) => [key, build(box, title)]));
        return box;
    }

    /** @returns {Array<[string, string]>} Pares [clave, titulo] de las filas activas. */
    _visibleMetrics() {
        return METRICS.filter(([, , option]) => !option || this.config[option])
            .map(([key, title]) => [key, _(title)]);
    }

    /**
     * Anillo con el porcentaje debajo.
     *
     * @param {St.BoxLayout} parent
     * @param {string} title
     * @returns {{value: St.Label, ring: St.DrawingArea, fraction: number}}
     */
    _buildRing(parent, title) {
        const column = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-system-ring'});
        const row = {value: null, ring: null, fraction: 0};
        row.ring = createDrawingArea((cr, width, height) => {
            const lineWidth = Math.max(3, Math.min(width, height) * RING_LINE_RATIO);
            drawRing(cr, {
                centerX: width / 2,
                centerY: height / 2,
                radius: Math.min(width, height) / 2 - lineWidth,
                lineWidth,
                fraction: row.fraction,
                trackColor: this.theme.foregroundColor,
                fillColor: this.theme.accentColor,
            });
        });
        row.value = new St.Label({text: '--', style_class: 'wm-system-value', x_align: Clutter.ActorAlign.CENTER});
        column.add_child(row.ring);
        column.add_child(new St.Label({text: title, style_class: 'wm-system-label', x_align: Clutter.ActorAlign.CENTER}));
        column.add_child(row.value);
        parent.add_child(column);
        return row;
    }

    /**
     * Anillo con el nombre y el porcentaje superpuestos en el centro, para
     * apilarlos en columna.
     *
     * @param {St.BoxLayout} parent
     * @param {string} title
     * @returns {{value: St.Label, ring: St.DrawingArea, fraction: number}}
     */
    _buildInnerRing(parent, title) {
        const cell = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
        const row = {value: null, ring: null, fraction: 0};
        row.ring = createDrawingArea((cr, width, height) => {
            const lineWidth = Math.max(3, Math.min(width, height) * STACKED_RING_LINE_RATIO);
            drawRing(cr, {
                centerX: width / 2,
                centerY: height / 2,
                radius: Math.min(width, height) / 2 - lineWidth,
                lineWidth,
                fraction: row.fraction,
                trackColor: this.theme.foregroundColor,
                fillColor: this.theme.accentColor,
            });
        });
        const center = makeBox(true, {x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        center.add_child(new St.Label({text: title, style_class: 'wm-system-label', x_align: Clutter.ActorAlign.CENTER}));
        row.value = new St.Label({text: '--', style_class: 'wm-system-value', x_align: Clutter.ActorAlign.CENTER});
        center.add_child(row.value);
        cell.add_child(row.ring);
        cell.add_child(center);
        parent.add_child(cell);
        return row;
    }

    /**
     * Grafica de historial con los porcentajes actuales encima. El disco
     * solo se muestra como cifra.
     *
     * @returns {St.BoxLayout}
     */
    _buildGraph() {
        const root = makeBox(true, {style_class: 'wm-system', x_expand: true, y_expand: true});
        const header = makeBox(false, {x_expand: true, style_class: 'wm-system-graph-header'});
        this._history = {cpu: [], memory: []};
        const legendColors = {cpu: this.theme.accentColor, memory: this.theme.foregroundColor};
        this._rows = {};
        for (const [key, title] of this._visibleMetrics()) {
            const item = makeBox(false, {x_expand: true});
            const style = legendColors[key] ? `color: ${legendColors[key]};` : '';
            item.add_child(new St.Label({text: `${title} `, style_class: 'wm-system-label', style}));
            const value = new St.Label({text: '--', style_class: 'wm-system-value'});
            item.add_child(value);
            header.add_child(item);
            this._rows[key] = {value, historyKey: GRAPH_SERIES.includes(key) ? key : null};
        }
        this._chart = createDrawingArea((cr, width, height) => drawLineChart(cr, width, height, {
            series: GRAPH_SERIES.map(key => ({values: this._history[key], color: legendColors[key]})),
            capacity: GRAPH_SAMPLES,
            gridColor: this.theme.foregroundColor,
        }));
        root.add_child(header);
        root.add_child(this._chart);
        return root;
    }

    /**
     * Medidor semicircular con el porcentaje debajo.
     *
     * @param {St.BoxLayout} parent
     * @param {string} title
     * @returns {{value: St.Label, ring: St.DrawingArea, fraction: number}}
     */
    _buildGauge(parent, title) {
        const column = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-system-ring'});
        const row = {value: null, ring: null, fraction: 0};
        row.ring = createDrawingArea((cr, width, height) => drawGauge(cr, width, height, {
            fraction: row.fraction,
            lineRatio: GAUGE_LINE_RATIO,
            trackColor: this.theme.foregroundColor,
            fillColor: this.theme.accentColor,
        }));
        row.value = new St.Label({text: '--', style_class: 'wm-system-value', x_align: Clutter.ActorAlign.CENTER});
        column.add_child(row.ring);
        column.add_child(row.value);
        column.add_child(new St.Label({text: title, style_class: 'wm-system-label', x_align: Clutter.ActorAlign.CENTER}));
        parent.add_child(column);
        return row;
    }

    /**
     * Cifra grande con el nombre debajo.
     *
     * @param {St.BoxLayout} parent
     * @param {string} title
     * @returns {{value: St.Label}}
     */
    _buildFigure(parent, title) {
        const column = makeBox(true, {x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const value = new St.Label({
            text: '--',
            style_class: 'wm-system-figure',
            style: `color: ${this.theme.accentColor};`,
            x_align: Clutter.ActorAlign.CENTER,
        });
        column.add_child(value);
        column.add_child(new St.Label({text: title, style_class: 'wm-system-label', x_align: Clutter.ActorAlign.CENTER}));
        parent.add_child(column);
        return {value};
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Abre la aplicacion configurada o la de monitor del sistema por defecto. */
    activate() {
        this.services.launcher.launchApp(this.config.appId, DEFAULT_APPS.system);
    }

    start() {
        this._previousCpu = null;
        this._refresh();
        const interval = Math.max(MIN_INTERVAL_SECONDS, Number(this.config.intervalSeconds) || 2);
        this.addInterval(interval, () => {
            this._refresh();
            return true;
        });
    }

    /**
     * @param {St.BoxLayout} parent
     * @param {string} title
     * @returns {{value: St.Label, fill: St.Widget}}
     */
    _buildRow(parent, title) {
        const row = makeBox(true, {style_class: 'wm-system-row', x_expand: true});
        const header = makeBox(false, {x_expand: true});
        header.add_child(new St.Label({text: title, style_class: 'wm-system-label', x_expand: true}));
        const value = new St.Label({text: '--', style_class: 'wm-system-value'});
        header.add_child(value);

        const track = new St.Widget({
            style_class: 'wm-bar-track',
            layout_manager: new Clutter.BinLayout(),
            x_expand: true,
        });
        // La barra se escala en X desde el borde izquierdo: no depende de
        // conocer el ancho real de la pista, que solo existe tras el layout.
        const fill = new St.Widget({
            style_class: 'wm-bar-fill',
            style: `background-color: ${this.theme.accentColor};`,
            x_expand: true,
            y_expand: true,
            pivot_point: new Graphene.Point({x: 0, y: 0.5}),
            scale_x: 0,
        });
        track.add_child(fill);

        row.add_child(header);
        row.add_child(track);
        parent.add_child(row);
        return {value, fill};
    }

    refresh() {
        this._refresh();
    }

    _refresh() {
        this._updateCpu();
        this._updateMemory();
        this._updateDisk();
        if (this._rows.temperature)
            this._updateTemperature();
        if (this._rows.network)
            this._updateNetwork();
        if (this._rows.gpu)
            this._updateGpu();
        this._chart?.queue_repaint();
    }

    _updateCpu() {
        try {
            const current = parseCpuTimes(readTextFile('/proc/stat'));
            if (this._previousCpu) {
                const usage = cpuUsage(this._previousCpu, current);
                this._setRow(this._rows.cpu, usage, `${Math.round(usage * 100)} %`);
            }
            this._previousCpu = current;
        } catch (error) {
            this._showError(this._rows.cpu, error);
        }
    }

    _updateMemory() {
        try {
            const memory = parseMeminfo(readTextFile('/proc/meminfo'));
            const usedBytes = (memory.totalKb - memory.availableKb) * 1024;
            this._setRow(this._rows.memory, memory.usedFraction,
                `${formatBytes(usedBytes)} / ${formatBytes(memory.totalKb * 1024)}`);
        } catch (error) {
            this._showError(this._rows.memory, error);
        }
    }

    _updateDisk() {
        this._diskReader ??= new DiskUsageReader();
        this._diskReader.read(this.config.diskPath, this.cancellable).then(usage => {
            if (!usage || this.destroyed)
                return;
            const used = usage.size - usage.free;
            this._setRow(this._rows.disk, usage.size > 0 ? used / usage.size : 0,
                `${formatBytes(used)} / ${formatBytes(usage.size)}`);
        }).catch(error => {
            if (!this.destroyed && !isCancelledError(error))
                this._showError(this._rows.disk, error);
        });
    }

    _updateTemperature() {
        try {
            this._temperaturePath ??= findCpuTemperature();
            if (!this._temperaturePath)
                throw new Error('No se encuentra el sensor de la CPU');
            const degrees = Number(readTextFile(this._temperaturePath)) / 1000;
            const text = formatTemperature(degrees);
            this._setRow(this._rows.temperature, degrees / MAX_TEMPERATURE, text, text);
        } catch (error) {
            this._showError(this._rows.temperature, error);
        }
    }

    _updateNetwork() {
        try {
            const current = {...parseNetDev(readTextFile('/proc/net/dev')), time: Date.now()};
            const previous = this._previousNetwork;
            this._previousNetwork = current;
            if (!previous)
                return;
            const {down, up} = networkRate(previous, current, (current.time - previous.time) / 1000);
            this._networkPeak = Math.max(this._networkPeak ?? MIN_NETWORK_PEAK, down, up);
            this._setRow(this._rows.network, Math.max(down, up) / this._networkPeak,
                `↓ ${formatRate(down)}  ↑ ${formatRate(up)}`, formatRate(Math.max(down, up)));
        } catch (error) {
            this._showError(this._rows.network, error);
        }
    }

    _updateGpu() {
        try {
            this._gpuPath ??= findGpuUsage();
            if (!this._gpuPath)
                throw new Error('El controlador de la GPU no informa de su uso');
            const fraction = Number(readTextFile(this._gpuPath)) / 100;
            this._setRow(this._rows.gpu, fraction, formatPercent(fraction));
        } catch (error) {
            this._showError(this._rows.gpu, error);
        }
    }

    /**
     * Las barras muestran el detalle en bytes; los anillos y el modelo
     * compacto, el porcentaje.
     *
     * @param {{value: St.Label, fill?: St.Widget, ring?: St.DrawingArea, fraction?: number,
     *     historyKey?: string | null}} row
     * @param {number} fraction
     * @param {string} detail
     * @param {string} [short] - Texto fuera de las barras; por defecto, el porcentaje.
     */
    _setRow(row, fraction, detail, short) {
        const value = Math.min(Math.max(fraction, 0), 1);
        row.value.text = row.fill ? detail : short ?? formatPercent(value);
        if (row.fill)
            row.fill.scale_x = value;
        if (row.ring) {
            // La RAM y el disco apenas cambian entre lecturas: repintar con
            // Cairo cada pocos segundos un anillo que se ve igual es gasto
            // puro. Por debajo de un punto la diferencia no se aprecia.
            const changed = Math.round(row.fraction * 100) !== Math.round(value * 100);
            row.fraction = value;
            if (changed)
                row.ring.queue_repaint();
        }
        if (row.historyKey)
            this._history[row.historyKey] = pushSample(this._history[row.historyKey], value, GRAPH_SAMPLES);
    }

    /**
     * Muestra el fallo en el propio widget y lo registra una sola vez por
     * fila para no llenar el journal cada pocos segundos.
     *
     * @param {{value: St.Label, fill?: St.Widget, logged?: boolean}} row
     * @param {Error} error
     */
    _showError(row, error) {
        row.value.text = 'n/d';
        if (row.fill)
            row.fill.scale_x = 0;
        if (!row.logged) {
            console.warn(`[widget-manager] Monitor del sistema: ${error.message}`);
            row.logged = true;
        }
    }
}
