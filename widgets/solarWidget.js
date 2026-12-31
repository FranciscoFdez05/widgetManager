/**
 * Widget de sol y luna: proxima salida o puesta del sol, cuenta atras,
 * horas de salida y puesta de hoy y fase lunar. El calculo es local; solo
 * se usa la red una vez para convertir la ciudad en coordenadas.
 *
 * Modelos: completo, arco solar (posicion del sol en el dia), compacto
 * (solo el proximo evento), luna (fase lunar dibujada) y horario (salida,
 * puesta y duracion del dia en filas).
 *
 * Pulsar la tarjeta abre la aplicacion del tiempo o, si no hay ninguna, la
 * prevision de la ciudad en el navegador (incluye salida y puesta del sol).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {formatCountdown, moonPhase, nextSunEvent, sunTimes} from '../core/solar.js';
import {buildForecastPageUrl} from '../core/weatherModel.js';
import {dayProgress} from '../core/widgetGraphics.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawMoon, drawSunArc} from '../shell/drawing.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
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

/**
 * Asigna el texto solo si la etiqueta existe en el modelo actual.
 *
 * @param {St.Label | undefined} label
 * @param {string} text
 */
function setText(label, text) {
    if (label)
        label.text = text;
}

export class SolarWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const root = makeBox(true, {style_class: 'wm-solar', x_expand: true, y_expand: true});
        this._eventName = new St.Label({style_class: 'wm-solar-event', style: `color: ${this.theme.accentColor};`});

        if (this.variant === 'compact') {
            root.y_align = Clutter.ActorAlign.CENTER;
            this._eventTime = new St.Label({style_class: 'wm-solar-time', text: '--:--', x_align: Clutter.ActorAlign.CENTER});
            this._eventName.x_align = Clutter.ActorAlign.CENTER;
            root.add_child(this._eventName);
            root.add_child(this._eventTime);
            return root;
        }

        this._city = new St.Label({style_class: 'wm-solar-city', text: this.config.city || ''});
        if (this.variant === 'moon')
            return this._buildMoon(root);
        root.add_child(this._city);
        if (this.variant === 'times')
            return this._buildTimes(root);
        if (this.variant === 'arc') {
            this._progress = null;
            this._arc = createDrawingArea((cr, width, height) => drawSunArc(cr, width, height, {
                progress: this._progress,
                foreground: this.theme.foregroundColor,
                accent: this.theme.accentColor,
            }));
            root.add_child(this._eventName);
            root.add_child(this._arc);
        } else {
            this._eventTime = new St.Label({style_class: 'wm-solar-time', text: '--:--'});
            this._countdown = new St.Label({style_class: 'wm-solar-detail'});
            this._moon = new St.Label({style_class: 'wm-solar-detail'});
            [this._eventName, this._eventTime, this._countdown, this._moon].forEach(child => root.add_child(child));
        }

        const footer = makeBox(false, {x_expand: true, y_expand: !this._arc, y_align: Clutter.ActorAlign.END});
        this._sunrise = new St.Label({style_class: 'wm-solar-footer', x_expand: true});
        this._sunset = new St.Label({style_class: 'wm-solar-footer'});
        footer.add_child(this._sunrise);
        footer.add_child(this._sunset);
        root.add_child(footer);
        return root;
    }

    /**
     * @param {St.BoxLayout} root - Vacia.
     * @returns {St.BoxLayout} Luna dibujada a la izquierda y fase, iluminacion y ciudad a la derecha.
     */
    _buildMoon(root) {
        const row = makeBox(false, {style_class: 'wm-solar-moon', x_expand: true, y_expand: true});
        this._cycleFraction = 0;
        this._moonArt = createDrawingArea((cr, width, height) => drawMoon(cr, width, height, {
            cycleFraction: this._cycleFraction,
            lightColor: this.theme.foregroundColor,
            shadowColor: this.theme.foregroundColor,
        }));
        const info = makeBox(true, {x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._moonName = new St.Label({style_class: 'wm-solar-time wm-solar-moon-name'});
        this._moon = new St.Label({style_class: 'wm-solar-detail'});
        [this._moonName, this._moon, this._city, this._eventName].forEach(child => info.add_child(child));
        row.add_child(this._moonArt);
        row.add_child(info);
        root.add_child(row);
        return root;
    }

    /**
     * @param {St.BoxLayout} root - Ya contiene la ciudad.
     * @returns {St.BoxLayout} Una fila por dato y el proximo evento debajo.
     */
    _buildTimes(root) {
        const rows = makeBox(true, {x_expand: true, y_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const addRow = title => {
            const row = makeBox(false, {x_expand: true, style_class: 'wm-solar-row'});
            row.add_child(new St.Label({text: title, style_class: 'wm-solar-detail', x_expand: true}));
            const value = new St.Label({text: '--:--', style_class: 'wm-solar-row-value'});
            row.add_child(value);
            rows.add_child(row);
            return value;
        };
        this._sunriseValue = addRow(_('Amanecer'));
        this._sunsetValue = addRow(_('Atardecer'));
        this._dayLength = addRow(_('Duracion del dia'));
        this._dayLength.style = `color: ${this.theme.accentColor};`;
        root.add_child(rows);
        root.add_child(this._eventName);
        return root;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    activate() {
        this.services.launcher.launchApp(this.config.appId, DEFAULT_APPS.weather,
            {fallbackUri: buildForecastPageUrl(this._place)});
    }

    start() {
        this.runTask(async () => {
            this._place = await this.services.geocoder.resolve(this.config.city, this.cancellable);
            if (this.destroyed)
                return;
            setText(this._city, this._place.name);
            this._refresh();
            // start() se repite al reintentar o al volver la red: un solo ciclo.
            this._refreshId ||= this.addInterval(REFRESH_SECONDS, () => {
                this._refresh();
                return true;
            });
        }, error => {
            this._eventName.text = _('Ubicacion no disponible');
            console.warn(`[widget-manager] Sol y luna (${this.config.city}): ${error.message}`);
            this.scheduleOnce('retry', RETRY_SECONDS, () => this.start());
        });
    }

    /** @returns {boolean} */
    get usesNetwork() {
        return true;
    }

    /** Sin ubicacion todavia, reintenta resolverla; con ella, recalcula. */
    refresh() {
        if (this._place)
            this._refresh();
        else
            this.start();
    }

    _refresh() {
        const now = new Date();
        const {latitude, longitude} = this._place;
        const next = nextSunEvent(now, latitude, longitude);
        const today = sunTimes(now, latitude, longitude);
        const moon = moonPhase(now);

        if (next) {
            const name = next.type === 'sunrise' ? _('AMANECER') : _('ATARDECER');
            // En el arco no hay etiqueta de hora: va junto al nombre.
            this._eventName.text = this._eventText(name, next.at, now);
            setText(this._eventTime, formatLocalTime(next.at));
            setText(this._countdown, _`En ${formatCountdown(next.at - now)}`);
        } else {
            this._eventName.text = today.kind === 'polar-night' ? _('NOCHE POLAR') : _('SOL DE MEDIANOCHE');
            setText(this._eventTime, '--:--');
            setText(this._countdown, '');
        }
        if (this._moonArt) {
            this._moonName.text = _(moon.name);
            this._moon.text = _`${Math.round(moon.illumination * 100)} % iluminada`;
            this._cycleFraction = moon.cycleFraction;
            this._moonArt.queue_repaint();
        } else {
            setText(this._moon, `${_(moon.name)} · ${Math.round(moon.illumination * 100)} %`);
        }
        setText(this._sunriseValue, formatLocalTime(today.sunrise));
        setText(this._sunsetValue, formatLocalTime(today.sunset));
        setText(this._dayLength, today.sunrise && today.sunset ? formatCountdown(today.sunset - today.sunrise) : '--');
        setText(this._sunrise, _`Sale ${formatLocalTime(today.sunrise)}`);
        setText(this._sunset, _`Se pone ${formatLocalTime(today.sunset)}`);
        if (this._arc) {
            this._progress = dayProgress(now, today.sunrise, today.sunset);
            this._arc.queue_repaint();
        }
    }

    /**
     * Texto del proximo evento segun el modelo: en el arco y la luna no hay
     * etiqueta de hora aparte, asi que va junto al nombre; en el horario las
     * horas ya estan en las filas y se muestra la cuenta atras.
     *
     * @param {string} name - AMANECER o ATARDECER.
     * @param {Date} at
     * @param {Date} now
     * @returns {string}
     */
    _eventText(name, at, now) {
        if (this._arc || this._moonArt)
            return `${name} ${formatLocalTime(at)}`;
        if (this._dayLength)
            return _`${name} en ${formatCountdown(at - now)}`;
        return name;
    }
}
