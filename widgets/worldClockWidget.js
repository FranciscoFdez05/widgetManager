/**
 * Widget de reloj mundial: hora actual en varias zonas horarias.
 * Pulsar la tarjeta abre GNOME Relojes (o la aplicacion configurada).
 *
 * Modelos: lista (una fila por zona), columnas (una columna por zona con
 * la hora grande) y analogicos (una esfera por zona).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {clockHandAngles} from '../core/widgetGraphics.js';
import {dayOffsetLabel, parseZoneList, zoneLabel} from '../core/worldClock.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawClockFace} from '../shell/drawing.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 15;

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
            const record = {timeZone, offset, time: null, face: null, angles: clockHandAngles(0, 0, 0)};
            root.add_child(isList
                ? this._buildListRow(zoneId, record)
                : this._buildColumn(zoneId, record));
            this._rows.push(record);
        }
        if (this._rows.length === 0)
            root.add_child(new St.Label({text: 'Sin zonas validas', style_class: 'wm-world-city'}));
        return root;
    }

    /**
     * @param {string} zoneId
     * @param {object} record - Se completa con la etiqueta de la hora.
     * @returns {St.BoxLayout}
     */
    _buildListRow(zoneId, record) {
        const row = makeBox(false, {x_expand: true, style_class: 'wm-world-row'});
        row.add_child(new St.Label({text: zoneLabel(zoneId), style_class: 'wm-world-city', x_expand: true}));
        record.time = new St.Label({style_class: 'wm-world-time'});
        row.add_child(record.offset);
        row.add_child(record.time);
        return row;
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

    _refresh() {
        const format = this.settings.get_boolean('clock-24h') ? '%H:%M' : '%I:%M %p';
        const localDate = GLib.DateTime.new_now_local().format('%F');
        for (const record of this._rows) {
            const now = GLib.DateTime.new_now(record.timeZone);
            if (record.time)
                record.time.text = now.format(format);
            if (record.face) {
                record.angles = clockHandAngles(now.get_hour(), now.get_minute(), now.get_second());
                record.face.queue_repaint();
            }
            record.offset.text = dayOffsetLabel(now.format('%F'), localDate);
        }
    }
}
