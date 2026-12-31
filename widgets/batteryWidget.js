/**
 * Widget con la bateria del equipo y de sus perifericos (raton, teclado,
 * auriculares...). Modelos: lista con barras, anillos, compacto, medidores
 * y principal (el primer dispositivo en grande).
 */

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawGauge, drawRing} from '../shell/drawing.js';
import {readPowerDevices} from '../shell/powerDevices.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 60;
const RING_LINE_RATIO = 0.12;
const GAUGE_LINE_RATIO = 0.22;
const PRIMARY_RATIO = 0.36;
const ICON_SIZE = 16;

export class BatteryWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        this._isRow = this.variant === 'rings' || this.variant === 'gauges';
        return makeBox(!this._isRow, {style_class: 'wm-battery', x_expand: true, y_expand: true});
    }

    start() {
        this.refresh();
        this.addInterval(REFRESH_SECONDS, () => {
            this.refresh();
            return true;
        });
    }

    refresh() {
        this.runTask(async () => {
            const devices = await readPowerDevices(this.cancellable);
            if (!this.destroyed)
                this._render(devices);
        }, error => {
            console.warn(`[widget-manager] Bateria: ${error.message}`);
            this._render([]);
        });
    }

    /**
     * @param {Array<import('../core/powerModel.js').PowerDevice>} devices
     */
    _render(devices) {
        // Se redibuja entero solo si algo cambia: la bateria se mueve un
        // punto cada varios minutos.
        const signature = JSON.stringify(devices);
        if (signature === this._signature)
            return;
        this._signature = signature;
        this.actor.destroy_all_children();
        if (devices.length === 0) {
            const label = new St.Label({text: _('No hay dispositivos con bateria'), style_class: 'wm-body', x_expand: true});
            label.clutter_text.line_wrap = true;
            this.actor.add_child(label);
            return;
        }
        const build = {
            rings: device => this._buildDial(device, false),
            gauges: device => this._buildDial(device, true),
            compact: device => this._buildHeader(device),
        }[this.variant] ?? (device => this._buildBar(device));
        if (this.variant === 'primary')
            this._renderPrimary(devices[0]);
        else
            devices.forEach(device => this.actor.add_child(build(device)));
    }

    /**
     * @param {import('../core/powerModel.js').PowerDevice} device
     * @returns {string}
     */
    _name(device) {
        return device.name || _(device.kind);
    }

    /**
     * @param {import('../core/powerModel.js').PowerDevice} device
     * @returns {string}
     */
    _percentText(device) {
        return device.charging ? `${device.percent} % ⚡` : `${device.percent} %`;
    }

    /**
     * @param {import('../core/powerModel.js').PowerDevice} device
     * @returns {St.BoxLayout} Icono, nombre y porcentaje.
     */
    _buildHeader(device) {
        const header = makeBox(false, {style_class: 'wm-battery', x_expand: true});
        header.add_child(new St.Icon({icon_name: device.icon, icon_size: ICON_SIZE}));
        const name = new St.Label({text: this._name(device), style_class: 'wm-body', x_expand: true});
        name.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        header.add_child(name);
        header.add_child(new St.Label({text: this._percentText(device), style_class: 'wm-system-value'}));
        return header;
    }

    /**
     * @param {number} fraction
     * @returns {St.Widget}
     */
    _buildTrack(fraction) {
        const track = new St.Widget({style_class: 'wm-bar-track', layout_manager: new Clutter.BinLayout(), x_expand: true});
        track.add_child(new St.Widget({
            style_class: 'wm-bar-fill',
            style: `background-color: ${this.theme.accentColor};`,
            x_expand: true,
            y_expand: true,
            pivot_point: new Graphene.Point({x: 0, y: 0.5}),
            scale_x: fraction,
        }));
        return track;
    }

    /**
     * @param {import('../core/powerModel.js').PowerDevice} device
     * @returns {St.BoxLayout}
     */
    _buildBar(device) {
        const row = makeBox(true, {x_expand: true});
        row.add_child(this._buildHeader(device));
        row.add_child(this._buildTrack(device.percent / 100));
        return row;
    }

    /**
     * @param {import('../core/powerModel.js').PowerDevice} device
     * @param {boolean} isGauge - Semicirculo en lugar de anillo.
     * @returns {St.BoxLayout}
     */
    _buildDial(device, isGauge) {
        const column = makeBox(true, {x_expand: true, y_expand: true});
        const colors = {trackColor: this.theme.foregroundColor, fillColor: this.theme.accentColor};
        const fraction = device.percent / 100;
        column.add_child(createDrawingArea((cr, width, height) => {
            if (isGauge) {
                drawGauge(cr, width, height, {fraction, lineRatio: GAUGE_LINE_RATIO, ...colors});
                return;
            }
            const lineWidth = Math.max(3, Math.min(width, height) * RING_LINE_RATIO);
            drawRing(cr, {
                centerX: width / 2, centerY: height / 2, radius: Math.min(width, height) / 2 - lineWidth,
                lineWidth, fraction, ...colors,
            });
        }));
        const caption = makeBox(false, {style_class: 'wm-battery', x_align: Clutter.ActorAlign.CENTER});
        caption.add_child(new St.Icon({icon_name: device.icon, icon_size: ICON_SIZE}));
        caption.add_child(new St.Label({text: this._percentText(device), style_class: 'wm-system-value'}));
        column.add_child(caption);
        return column;
    }

    /**
     * @param {import('../core/powerModel.js').PowerDevice} device
     */
    _renderPrimary(device) {
        const fontSize = Math.max(24, Math.round(this.size.height * PRIMARY_RATIO));
        this.actor.add_child(new St.Label({text: this._name(device), style_class: 'wm-soft'}));
        this.actor.add_child(new St.Label({
            text: this._percentText(device),
            style_class: 'wm-figure',
            style: `font-size: ${fontSize}px;`,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this.actor.add_child(this._buildTrack(device.percent / 100));
    }
}
