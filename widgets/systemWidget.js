/**
 * Widget de monitor del sistema: CPU, memoria y disco, en tres modelos:
 * barras con el detalle en bytes, anillos con el porcentaje y compacto
 * (solo porcentajes grandes).
 *
 * Lee /proc directamente (ficheros virtuales que se generan al instante en
 * memoria, por lo que la lectura sincrona no bloquea la shell) y el espacio
 * de disco con Gio.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import {cpuUsage, formatBytes, parseCpuTimes, parseMeminfo} from '../core/systemParsers.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawRing} from '../shell/drawing.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

const MIN_INTERVAL_SECONDS = 1;
const DISK_ATTRIBUTES = 'filesystem::size,filesystem::free';
const decoder = new TextDecoder();
const RING_LINE_RATIO = 0.12;

/**
 * @param {number} fraction
 * @returns {string} Porcentaje redondeado, por ejemplo `63 %`.
 */
function formatPercent(fraction) {
    return `${Math.round(Math.min(Math.max(fraction, 0), 1) * 100)} %`;
}

/**
 * @param {string} path
 * @returns {string}
 * @throws {GLib.Error} Si no se puede leer.
 */
function readTextFile(path) {
    const [, contents] = GLib.file_get_contents(path);
    return decoder.decode(contents);
}

export class SystemWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const isBars = this.variant !== 'rings' && this.variant !== 'compact';
        const box = makeBox(isBars, {
            style_class: isBars ? 'wm-system' : 'wm-system wm-system-columns',
            x_expand: true,
            y_expand: true,
            y_align: isBars ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL,
        });
        const build = {
            rings: (parent, title) => this._buildRing(parent, title),
            compact: (parent, title) => this._buildFigure(parent, title),
        }[this.variant] ?? ((parent, title) => this._buildRow(parent, title));
        this._rows = {
            cpu: build(box, 'CPU'),
            memory: build(box, 'RAM'),
            disk: build(box, 'Disco'),
        };
        return box;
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

    _refresh() {
        this._updateCpu();
        this._updateMemory();
        this._updateDisk();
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
        try {
            const file = Gio.File.new_for_path(this.config.diskPath || '/');
            const info = file.query_filesystem_info(DISK_ATTRIBUTES, null);
            const size = info.get_attribute_uint64('filesystem::size');
            const free = info.get_attribute_uint64('filesystem::free');
            const used = size - free;
            this._setRow(this._rows.disk, size > 0 ? used / size : 0,
                `${formatBytes(used)} / ${formatBytes(size)}`);
        } catch (error) {
            this._showError(this._rows.disk, error);
        }
    }

    /**
     * Las barras muestran el detalle en bytes; los anillos y el modelo
     * compacto, el porcentaje.
     *
     * @param {{value: St.Label, fill?: St.Widget, ring?: St.DrawingArea, fraction?: number}} row
     * @param {number} fraction
     * @param {string} detail
     */
    _setRow(row, fraction, detail) {
        const value = Math.min(Math.max(fraction, 0), 1);
        row.value.text = row.fill ? detail : formatPercent(value);
        if (row.fill)
            row.fill.scale_x = value;
        if (row.ring) {
            row.fraction = value;
            row.ring.queue_repaint();
        }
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
