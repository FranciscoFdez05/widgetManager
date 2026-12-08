/**
 * Widget del tiempo con datos de Open-Meteo (gratuito y sin clave).
 * Pulsar la tarjeta abre GNOME Tiempo (o la aplicacion configurada) y, si
 * no hay ninguna instalada, la prevision de la ciudad en el navegador.
 *
 * Modelos: completo (actual, rango y horas si caben), compacto (icono y
 * temperatura grandes) y prevision (cabecera reducida y horas siempre
 * visibles).
 */

import Clutter from 'gi://Clutter';
import St from 'gi://St';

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

export class WeatherWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        if (this.variant === 'compact')
            return this._buildCompact();
        return this._buildFull();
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
        this.addInterval(seconds, () => {
            this._load();
            return false;
        });
    }

    /** @returns {number} */
    _hourlyCount() {
        if (this.variant === 'compact')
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
        this._icon.icon_name = info.icon;
        this._condition.text = info.label;
        if (this._range)
            this._range.text = `M:${Math.round(forecast.today.max)}${unit} m:${Math.round(forecast.today.min)}${unit}`;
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
     * @param {Error} error
     */
    _showError(error) {
        this._condition.text = 'Sin datos';
        if (this._range)
            this._range.text = '';
        console.warn(`[widget-manager] Tiempo (${this.config.city}): ${error.message}`);
    }
}
