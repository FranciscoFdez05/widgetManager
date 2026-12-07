/**
 * Widget de reloj mundial: hora actual en varias zonas horarias.
 * Pulsar la tarjeta abre GNOME Relojes (o la aplicacion configurada).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {dayOffsetLabel, parseZoneList, zoneLabel} from '../core/worldClock.js';
import {makeBox} from '../shell/compat.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 15;

export class WorldClockWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const root = makeBox(true, {style_class: 'wm-world', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        this._rows = [];
        for (const zoneId of parseZoneList(this.config.zones)) {
            // new_identifier devuelve null con zonas que el sistema no conoce.
            const timeZone = GLib.TimeZone.new_identifier(zoneId);
            if (!timeZone)
                continue;
            const row = makeBox(false, {x_expand: true, style_class: 'wm-world-row'});
            row.add_child(new St.Label({text: zoneLabel(zoneId), style_class: 'wm-world-city', x_expand: true}));
            const offset = new St.Label({style_class: 'wm-world-offset', style: `color: ${this.theme.accentColor};`});
            const time = new St.Label({style_class: 'wm-world-time'});
            row.add_child(offset);
            row.add_child(time);
            root.add_child(row);
            this._rows.push({timeZone, time, offset});
        }
        if (this._rows.length === 0)
            root.add_child(new St.Label({text: 'Sin zonas validas', style_class: 'wm-world-city'}));
        return root;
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
        for (const {timeZone, time, offset} of this._rows) {
            const now = GLib.DateTime.new_now(timeZone);
            time.text = now.format(format);
            offset.text = dayOffsetLabel(now.format('%F'), localDate);
        }
    }
}
