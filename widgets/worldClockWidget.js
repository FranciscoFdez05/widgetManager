/**
 * Widget de reloj mundial: hora actual en varias zonas horarias.
 * Pulsar la tarjeta abre GNOME Relojes (o la aplicacion configurada).
 *
 * Modelos: lista (una fila por zona), columnas (una columna por zona con
 * la hora grande), analogicos (una esfera por zona), principal (la primera
 * zona en grande y el resto en filas) y dia y noche (lista con un icono de
 * sol o luna segun la hora de cada zona).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {clockHandAngles} from '../core/widgetGraphics.js';
import {dayOffsetLabel, isDaytime, parseZoneList, zoneLabel} from '../core/worldClock.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawClockFace} from '../shell/drawing.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 15;
const PRIMARY_FONT_RATIO = 0.24;
const DAY_ICON = 'weather-clear-symbolic';
const NIGHT_ICON = 'weather-clear-night-symbolic';

export class WorldClockWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const isList = this.variant !== 'columns' && this.variant !== 'analog';
        const root = makeBox(isList, {style_class: 'wm-world', x_expand: true, y_expand: true,
            y_align: isList ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL});
        this._rows = [];
        for (const zoneId of parseZoneList(this.config.zones)) {
            // new_identifier devuelve null con zonas que el sistema no conoce.
            const timeZone = GLib.TimeZone.new_identifier(zoneId);
            if (!timeZone)
                continue;
            const offset = new St.Label({style_class: 'wm-world-offset', style: `color: ${this.theme.accentColor};`,
                x_align: isList ? Clutter.ActorAlign.FILL : Clutter.ActorAlign.CENTER});
            const record = {timeZone, offset, time: null, face: null, icon: null, angles: clockHandAngles(0, 0, 0)};
            let child;
            if (!isList)
                child = this._buildColumn(zoneId, record);
            else if (this.variant === 'primary' && this._rows.length === 0)
                child = this._buildPrimary(zoneId, record);
            else
                child = this._buildListRow(zoneId, record);
            root.add_child(child);
            this._rows.push(record);
        }
        if (this._rows.length === 0)
            root.add_child(new St.Label({text: _('Sin zonas validas'), style_class: 'wm-world-city'}));
        return root;
    }

    /**
     * @param {string} zoneId
     * @param {object} record - Se completa con la etiqueta de la hora.
     * @returns {St.BoxLayout}
     */
    _buildListRow(zoneId, record) {
        const row = makeBox(false, {x_expand: true, style_class: 'wm-world-row'});
        if (this.variant === 'daynight') {
            record.icon = new St.Icon({icon_name: DAY_ICON, icon_size: 16, style_class: 'wm-world-icon',
                y_align: Clutter.ActorAlign.CENTER});
            row.add_child(record.icon);
        }
        row.add_child(new St.Label({text: zoneLabel(zoneId), style_class: 'wm-world-city', x_expand: true}));
        record.time = new St.Label({style_class: 'wm-world-time'});
        row.add_child(record.offset);
        row.add_child(record.time);
        return row;
    }

    /**
     * Zona principal: hora grande con la ciudad y el desfase debajo.
     *
     * @param {string} zoneId
     * @param {object} record - Se completa con la etiqueta de la hora.
     * @returns {St.BoxLayout}
     */
    _buildPrimary(zoneId, record) {
        const box = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-world-primary'});
        const fontSize = Math.max(22, Math.round(this.size.height * PRIMARY_FONT_RATIO));
        record.time = new St.Label({style_class: 'wm-world-time', style: `font-size: ${fontSize}px;`});
        const caption = makeBox(false, {x_expand: true});
        caption.add_child(new St.Label({text: zoneLabel(zoneId), style_class: 'wm-world-city',
            style: `color: ${this.theme.accentColor};`}));
        caption.add_child(record.offset);
        box.add_child(record.time);
        box.add_child(caption);
        return box;
    }

    /**
     * Columna con la hora (o una esfera) arriba y la ciudad debajo.
     *
     * @param {string} zoneId
     * @param {object} record - Se completa con la hora o la esfera.
     * @returns {St.BoxLayout}
     */
    _buildColumn(zoneId, record) {
        const column = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-world-column'});
        if (this.variant === 'analog') {
            record.face = createDrawingArea((cr, width, height) => drawClockFace(cr, width, height, {
                angles: record.angles,
                foreground: this.theme.foregroundColor,
                accent: this.theme.accentColor,
                showSeconds: false,
            }));
            column.add_child(record.face);
        } else {
            record.time = new St.Label({style_class: 'wm-world-time wm-world-time-big', x_align: Clutter.ActorAlign.CENTER,
                y_expand: true, y_align: Clutter.ActorAlign.CENTER});
            column.add_child(record.time);
        }
        column.add_child(new St.Label({text: zoneLabel(zoneId), style_class: 'wm-world-city',
            x_align: Clutter.ActorAlign.CENTER}));
        column.add_child(record.offset);
        return column;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    activate() {
        this.services.launcher.launchApp(this.config.appId, DEFAULT_APPS.clock);
    }

    start() {
        this._refresh();
        this.addInterval(REFRESH_SECONDS, () => {
            this._refresh();
            return true;
        });
    }

    refresh() {
        this._refresh();
    }

    _refresh() {
        const format = this.settings.get_boolean('clock-24h') ? '%H:%M' : '%I:%M %p';
        const localDate = GLib.DateTime.new_now_local().format('%F');
        for (const record of this._rows) {
            const now = GLib.DateTime.new_now(record.timeZone);
            if (record.time)
                record.time.text = now.format(format);
            if (record.icon) {
                const daytime = isDaytime(now.get_hour());
                record.icon.icon_name = daytime ? DAY_ICON : NIGHT_ICON;
                record.icon.style = daytime ? `color: ${this.theme.accentColor};` : '';
            }
            if (record.face) {
                record.angles = clockHandAngles(now.get_hour(), now.get_minute(), now.get_second());
                record.face.queue_repaint();
            }
            record.offset.text = dayOffsetLabel(now.format('%F'), localDate);
        }
    }
}
