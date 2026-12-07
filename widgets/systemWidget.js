/**
 * Widget de monitor del sistema: CPU, memoria y disco.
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
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

const MIN_INTERVAL_SECONDS = 1;
const DISK_ATTRIBUTES = 'filesystem::size,filesystem::free';
const decoder = new TextDecoder();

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
        const box = makeBox(true, {
            style_class: 'wm-system',
            x_expand: true,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._rows = {
            cpu: this._buildRow(box, 'CPU'),
            memory: this._buildRow(box, 'RAM'),
            disk: this._buildRow(box, 'Disco'),
        };
        return box;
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
     * @param {{value: St.Label, fill: St.Widget}} row
     * @param {number} fraction
     * @param {string} text
     */
    _setRow(row, fraction, text) {
        row.value.text = text;
        row.fill.scale_x = Math.min(Math.max(fraction, 0), 1);
    }

    /**
     * Muestra el fallo en el propio widget y lo registra una sola vez por
     * fila para no llenar el journal cada pocos segundos.
     *
     * @param {{value: St.Label, fill: St.Widget, logged?: boolean}} row
     * @param {Error} error
     */
    _showError(row, error) {
        row.value.text = 'n/d';
        row.fill.scale_x = 0;
        if (!row.logged) {
            console.warn(`[widget-manager] Monitor del sistema: ${error.message}`);
            row.logged = true;
        }
    }
}
