/**
 * Widget de sol y luna: proxima salida o puesta del sol, cuenta atras,
 * horas de salida y puesta de hoy y fase lunar. El calculo es local; solo
 * se usa la red una vez para convertir la ciudad en coordenadas.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {formatCountdown, moonPhase, nextSunEvent, sunTimes} from '../core/solar.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 60;
const RETRY_SECONDS = 5 * 60;

/**
 * @param {Date | null} date
 * @returns {string} Hora local `HH:MM` o `--:--`.
 */
function formatLocalTime(date) {
    if (!date)
        return '--:--';
    return GLib.DateTime.new_from_unix_local(Math.floor(date.getTime() / 1000)).format('%H:%M');
}

export class SolarWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const root = makeBox(true, {style_class: 'wm-solar', x_expand: true, y_expand: true});
        this._city = new St.Label({style_class: 'wm-solar-city', text: this.config.city || ''});
        this._eventName = new St.Label({style_class: 'wm-solar-event', style: `color: ${this.theme.accentColor};`});
        this._eventTime = new St.Label({style_class: 'wm-solar-time', text: '--:--'});
        this._countdown = new St.Label({style_class: 'wm-solar-detail'});
        this._moon = new St.Label({style_class: 'wm-solar-detail'});

        const footer = makeBox(false, {x_expand: true, y_expand: true, y_align: Clutter.ActorAlign.END});
        this._sunrise = new St.Label({style_class: 'wm-solar-footer', x_expand: true});
        this._sunset = new St.Label({style_class: 'wm-solar-footer'});
        footer.add_child(this._sunrise);
        footer.add_child(this._sunset);

        [this._city, this._eventName, this._eventTime, this._countdown, this._moon, footer]
            .forEach(child => root.add_child(child));
        return root;
    }

    start() {
        this.runTask(async () => {
            this._place = await this.services.geocoder.resolve(this.config.city, this.cancellable);
            if (this.destroyed)
                return;
            this._city.text = this._place.name;
            this._refresh();
            this.addInterval(REFRESH_SECONDS, () => {
                this._refresh();
                return true;
            });
        }, error => {
            this._eventName.text = 'Ubicacion no disponible';
            console.warn(`[widget-manager] Sol y luna (${this.config.city}): ${error.message}`);
            this.addInterval(RETRY_SECONDS, () => {
                this.start();
                return false;
            });
        });
    }

    _refresh() {
        const now = new Date();
        const {latitude, longitude} = this._place;
        const next = nextSunEvent(now, latitude, longitude);
        const today = sunTimes(now, latitude, longitude);
        const moon = moonPhase(now);

        if (next) {
            this._eventName.text = next.type === 'sunrise' ? 'AMANECER' : 'ATARDECER';
            this._eventTime.text = formatLocalTime(next.at);
            this._countdown.text = `En ${formatCountdown(next.at - now)}`;
        } else {
            this._eventName.text = today.kind === 'polar-night' ? 'NOCHE POLAR' : 'SOL DE MEDIANOCHE';
            this._eventTime.text = '--:--';
            this._countdown.text = '';
        }
        this._moon.text = `${moon.name} · ${Math.round(moon.illumination * 100)} %`;
        this._sunrise.text = `Sale ${formatLocalTime(today.sunrise)}`;
        this._sunset.text = `Se pone ${formatLocalTime(today.sunset)}`;
    }
}
