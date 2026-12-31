/**
 * Widget del tiempo con datos de Open-Meteo (gratuito y sin clave).
 * Pulsar la tarjeta abre GNOME Tiempo (o la aplicacion configurada) y, si
 * no hay ninguna instalada, la prevision de la ciudad en el navegador.
 *
 * Modelos: completo (actual, rango y horas si caben), compacto (icono y
 * temperatura grandes), prevision (cabecera reducida y horas siempre
 * visibles), detallado (sensacion termica, humedad y viento) y minimalista
 * (solo la temperatura y el estado, sin icono).
 */

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {_, N_} from '../core/i18n.js';
import {buildForecastPageUrl, buildForecastUrl, parseForecast, weatherCodeInfo} from '../core/weatherModel.js';
import {makeBox} from '../shell/compat.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 30 * 60;
const RETRY_SECONDS = 5 * 60;
const FORECAST_CACHE_SECONDS = 10 * 60;
// Por debajo de esta altura no caben las horas de prevision.
const MIN_HEIGHT_FOR_HOURLY = 150;
const DEFAULT_FORECAST_HOURS = 6;
const COMPACT_FONT_RATIO = 0.3;
const MINIMAL_FONT_RATIO = 0.42;
/** Modelos que no muestran horas de prevision. */
const NO_HOURLY_VARIANTS = new Set(['compact', 'detailed', 'minimal']);
const DETAIL_ROWS = Object.freeze([
    ['apparentTemperature', N_('Sensacion')],
    ['humidity', N_('Humedad')],
    ['windSpeed', N_('Viento')],
]);

export class WeatherWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        if (this.variant === 'compact')
            return this._buildCompact();
        if (this.variant === 'minimal')
            return this._buildMinimal();
        if (this.variant === 'detailed')
            return this._buildDetailed();
        return this._buildFull();
    }

    /** @returns {St.BoxLayout} Temperatura grande con la ciudad y el estado debajo. */
    _buildMinimal() {
        const root = makeBox(true, {style_class: 'wm-weather', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        const fontSize = Math.max(24, Math.round(this.size.height * MINIMAL_FONT_RATIO));
        this._temperature = new St.Label({style_class: 'wm-weather-temp wm-weather-temp-light',
            style: `font-size: ${fontSize}px;`, text: '--'});
        this._condition = new St.Label({style_class: 'wm-weather-condition', style: `color: ${this.theme.accentColor};`});
        this._city = new St.Label({style_class: 'wm-weather-city', text: this.config.city || ''});
        [this._temperature, this._condition, this._city].forEach(child => root.add_child(child));
        return root;
    }

    /** @returns {St.BoxLayout} Cabecera con el estado actual y una fila por dato. */
    _buildDetailed() {
        const root = makeBox(true, {style_class: 'wm-weather', x_expand: true, y_expand: true});
        const top = makeBox(false, {x_expand: true});
        this._icon = new St.Icon({
            icon_name: 'weather-clear-symbolic',
            icon_size: 32,
            y_align: Clutter.ActorAlign.CENTER,
            style: `color: ${this.theme.accentColor};`,
        });
        const titles = makeBox(true, {x_expand: true, style_class: 'wm-weather-detail-titles'});
        this._city = new St.Label({style_class: 'wm-weather-city', text: this.config.city || ''});
        this._condition = new St.Label({style_class: 'wm-weather-condition'});
        titles.add_child(this._city);
        titles.add_child(this._condition);
        this._temperature = new St.Label({style_class: 'wm-weather-temp', text: '--', y_align: Clutter.ActorAlign.CENTER});
        [this._icon, titles, this._temperature].forEach(child => top.add_child(child));
        root.add_child(top);

        this._details = {};
        const rows = makeBox(true, {x_expand: true, y_expand: true, y_align: Clutter.ActorAlign.END});
        for (const [key, title] of DETAIL_ROWS) {
            const row = makeBox(false, {x_expand: true, style_class: 'wm-weather-detail'});
            row.add_child(new St.Label({text: _(title), style_class: 'wm-weather-condition', x_expand: true}));
            this._details[key] = new St.Label({text: '--', style_class: 'wm-weather-detail-value'});
            row.add_child(this._details[key]);
            rows.add_child(row);
        }
        root.add_child(rows);
        return root;
    }

    /** @returns {St.BoxLayout} */
    _buildCompact() {
        const root = makeBox(true, {style_class: 'wm-weather', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        const fontSize = Math.max(20, Math.round(this.size.height * COMPACT_FONT_RATIO));
        const main = makeBox(false, {x_align: Clutter.ActorAlign.CENTER, style_class: 'wm-weather-compact'});
        this._icon = new St.Icon({
            icon_name: 'weather-clear-symbolic',
            icon_size: fontSize,
            y_align: Clutter.ActorAlign.CENTER,
            style: `color: ${this.theme.accentColor};`,
        });
        this._temperature = new St.Label({style_class: 'wm-weather-temp', style: `font-size: ${fontSize}px;`,
            text: '--', y_align: Clutter.ActorAlign.CENTER});
        main.add_child(this._icon);
        main.add_child(this._temperature);

        this._city = new St.Label({style_class: 'wm-weather-city', text: this.config.city || '',
            x_align: Clutter.ActorAlign.CENTER});
        this._condition = new St.Label({style_class: 'wm-weather-condition', x_align: Clutter.ActorAlign.CENTER});
        root.add_child(main);
        root.add_child(this._city);
        root.add_child(this._condition);
        return root;
    }

    /** @returns {St.BoxLayout} */
    _buildFull() {
        const root = makeBox(true, {style_class: 'wm-weather', x_expand: true, y_expand: true});

        const top = makeBox(false, {x_expand: true});
        const left = makeBox(true, {x_expand: true});
        this._city = new St.Label({style_class: 'wm-weather-city', text: this.config.city || ''});
        this._temperature = new St.Label({style_class: 'wm-weather-temp', text: '--'});
        left.add_child(this._city);
        left.add_child(this._temperature);

        const right = makeBox(true, {x_align: Clutter.ActorAlign.END});
        this._icon = new St.Icon({
            icon_name: 'weather-clear-symbolic',
            icon_size: 32,
            x_align: Clutter.ActorAlign.END,
            style: `color: ${this.theme.accentColor};`,
        });
        this._condition = new St.Label({style_class: 'wm-weather-condition', x_align: Clutter.ActorAlign.END});
        this._range = new St.Label({style_class: 'wm-weather-range', x_align: Clutter.ActorAlign.END});
        right.add_child(this._icon);
        right.add_child(this._condition);
        right.add_child(this._range);

        top.add_child(left);
        top.add_child(right);
        root.add_child(top);

        if (this.variant === 'forecast')
            this._temperature.add_style_class_name('wm-weather-temp-small');
        this._hourly = makeBox(false, {style_class: 'wm-weather-hourly', x_expand: true, y_expand: true,
            y_align: this.variant === 'forecast' ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.END});
        root.add_child(this._hourly);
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
        this._load();
    }

    /** @returns {boolean} */
    get usesNetwork() {
        return true;
    }

    refresh() {
        this._load();
    }

    _load() {
        this.runTask(async () => {
            const place = await this.services.geocoder.resolve(this.config.city, this.cancellable);
            const json = await this.services.http.getJson(buildForecastUrl(place, this.config.units), {
                cancellable: this.cancellable,
                cacheSeconds: FORECAST_CACHE_SECONDS,
            });
            if (this.destroyed)
                return;
            this._place = place;
            this._render(place.name, parseForecast(json, this._hourlyCount()));
            this._scheduleNext(REFRESH_SECONDS);
        }, error => {
            this._showError(error);
            this._scheduleNext(RETRY_SECONDS);
        });
    }

    /**
     * @param {number} seconds
     */
    _scheduleNext(seconds) {
        this.scheduleOnce('load', seconds, () => this._load());
    }

    /** @returns {number} */
    _hourlyCount() {
        if (NO_HOURLY_VARIANTS.has(this.variant))
            return 0;
        if (this.variant === 'forecast')
            return Math.min(8, Number(this.config.hourlyCount) || DEFAULT_FORECAST_HOURS);
        if (this.size.height < MIN_HEIGHT_FOR_HOURLY)
            return 0;
        return Math.max(0, Math.min(8, Number(this.config.hourlyCount) || 0));
    }

    /**
     * @param {string} cityName
     * @param {import('../core/weatherModel.js').Forecast} forecast
     */
    _render(cityName, forecast) {
        const unit = '°';
        const info = weatherCodeInfo(forecast.current.code, forecast.current.isDay);
        this._city.text = cityName;
        this._temperature.text = `${Math.round(forecast.current.temperature)}${unit}`;
        if (this._icon)
            this._icon.icon_name = info.icon;
        this._condition.text = info.label;
        if (this._range)
            this._range.text = `M:${Math.round(forecast.today.max)}${unit} m:${Math.round(forecast.today.min)}${unit}`;
        if (this._details)
            this._renderDetails(forecast.current, unit);
        if (!this._hourly)
            return;

        const hourIconSize = this.variant === 'forecast' ? 24 : 16;
        this._hourly.destroy_all_children();
        for (const hour of forecast.hourly) {
            const column = makeBox(true, {x_expand: true, style_class: 'wm-weather-hour'});
            column.add_child(new St.Label({text: hour.time, style_class: 'wm-weather-hour-time',
                x_align: Clutter.ActorAlign.CENTER}));
            column.add_child(new St.Icon({icon_name: weatherCodeInfo(hour.code, hour.isDay).icon, icon_size: hourIconSize,
                x_align: Clutter.ActorAlign.CENTER}));
            column.add_child(new St.Label({text: `${Math.round(hour.temperature)}${unit}`,
                style_class: 'wm-weather-hour-temp', x_align: Clutter.ActorAlign.CENTER}));
            this._hourly.add_child(column);
        }
    }

    /**
     * @param {import('../core/weatherModel.js').Forecast['current']} current
     * @param {string} unit - Simbolo de la temperatura.
     */
    _renderDetails(current, unit) {
        const format = {
            apparentTemperature: value => `${Math.round(value)}${unit}`,
            humidity: value => `${Math.round(value)} %`,
            windSpeed: value => `${Math.round(value)} km/h`,
        };
        for (const [key] of DETAIL_ROWS) {
            const value = current[key];
            this._details[key].text = value === null ? '--' : format[key](value);
        }
    }

    /**
     * @param {Error} error
     */
    _showError(error) {
        this._condition.text = _('Sin datos');
        if (this._range)
            this._range.text = '';
        console.warn(`[widget-manager] Tiempo (${this.config.city}): ${error.message}`);
    }
}
