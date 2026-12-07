/**
 * Widget de reloj digital con fecha opcional.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {makeBox} from '../shell/compat.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

// Proporcion entre la altura de la tarjeta y el tamano de la hora: con ella
// el texto escala al redimensionar sin desbordar en las tarjetas bajas.
const TIME_FONT_RATIO = 0.36;
const MIN_TIME_FONT_PX = 18;

export class ClockWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const box = makeBox(true, {
            style_class: 'wm-clock',
            x_expand: true,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
        });

        const fontSize = Math.max(MIN_TIME_FONT_PX, Math.round(this.size.height * TIME_FONT_RATIO));
        this._timeLabel = new St.Label({
            style_class: 'wm-clock-time',
            style: `font-size: ${fontSize}px;`,
            x_align: Clutter.ActorAlign.CENTER,
        });
        box.add_child(this._timeLabel);

        if (this.config.showDate) {
            this._dateLabel = new St.Label({
                style_class: 'wm-clock-date',
                style: `color: ${this.theme.accentColor};`,
                x_align: Clutter.ActorAlign.CENTER,
            });
            box.add_child(this._dateLabel);
        }
        return box;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Abre la aplicacion configurada o la de relojes por defecto. */
    activate() {
        this.services.launcher.launchApp(this.config.appId, DEFAULT_APPS.clock);
    }

    start() {
        this._refresh();
        this.addInterval(1, () => {
            this._refresh();
            return true;
        });
    }

    _refresh() {
        const now = GLib.DateTime.new_now_local();
        this._timeLabel.text = now.format(this._timeFormat());
        if (this._dateLabel)
            this._dateLabel.text = now.format('%A, %e %B');
    }

    /** @returns {string} Formato de GLib.DateTime segun los ajustes. */
    _timeFormat() {
        const use24h = this.settings.get_boolean('clock-24h');
        const seconds = this.config.showSeconds ? ':%S' : '';
        return use24h ? `%H:%M${seconds}` : `%I:%M${seconds} %p`;
    }
}
