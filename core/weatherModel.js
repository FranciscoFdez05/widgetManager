/**
 * Modelo del widget del tiempo sobre la API de Open-Meteo (sin clave).
 * Construye las URL y transforma las respuestas. Modulo puro.
 */

import {_} from './i18n.js';

export const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
export const GEOCODING_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
/** Pagina web de prevision (yr.no) que acepta coordenadas sin necesitar id de ciudad. */
export const FORECAST_PAGE_ENDPOINT = 'https://www.yr.no/en/forecast/daily-table';
const FORECAST_PAGE_DECIMALS = 4;

/** Codigos WMO agrupados: [codigos, icono de dia, icono de noche, descripcion]. */
const WEATHER_GROUPS = [
    [[0], 'weather-clear-symbolic', 'weather-clear-night-symbolic', 'Despejado'],
    [[1, 2], 'weather-few-clouds-symbolic', 'weather-few-clouds-night-symbolic', 'Poco nuboso'],
    [[3], 'weather-overcast-symbolic', 'weather-overcast-symbolic', 'Nublado'],
    [[45, 48], 'weather-fog-symbolic', 'weather-fog-symbolic', 'Niebla'],
    [[51, 53, 55, 56, 57], 'weather-showers-scattered-symbolic', 'weather-showers-scattered-symbolic', 'Llovizna'],
    [[61, 63, 65, 66, 67, 80, 81, 82], 'weather-showers-symbolic', 'weather-showers-symbolic', 'Lluvia'],
    [[71, 73, 75, 77, 85, 86], 'weather-snow-symbolic', 'weather-snow-symbolic', 'Nieve'],
    [[95, 96, 99], 'weather-storm-symbolic', 'weather-storm-symbolic', 'Tormenta'],
];
const CODE_INDEX = new Map(WEATHER_GROUPS.flatMap(group => group[0].map(code => [code, group])));

/**
 * @param {number} code - Codigo WMO.
 * @param {boolean} isDay
 * @returns {{icon: string, label: string}}
 */
export function weatherCodeInfo(code, isDay) {
    const group = CODE_INDEX.get(code);
    if (!group)
        return {icon: 'weather-severe-alert-symbolic', label: _('Desconocido')};
    return {icon: isDay ? group[1] : group[2], label: _(group[3])};
}

/**
 * Parametros de una URL. GNOME Shell no tiene URLSearchParams.
 *
 * @param {Record<string, string>} params
 * @returns {string}
 */
function toQuery(params) {
    return Object.entries(params)
        .map(pair => pair.map(encodeURIComponent).join('=').replaceAll('%20', '+'))
        .join('&');
}

/**
 * @param {string} city
 * @returns {string}
 * @throws {RangeError} Si la ciudad esta vacia.
 */
export function buildGeocodingUrl(city) {
    const name = (city ?? '').trim();
    if (!name)
        throw new RangeError('Indica una ciudad');
    const params = toQuery({name, count: '1', language: 'es', format: 'json'});
    return `${GEOCODING_ENDPOINT}?${params}`;
}

/**
 * @typedef {object} Place
 * @property {string} name
 * @property {number} latitude
 * @property {number} longitude
 */

/**
 * @param {object} json - Respuesta de la API de geocodificacion.
 * @returns {Place | null} Null si no hay resultados.
 */
export function parseGeocoding(json) {
    const result = json?.results?.[0];
    if (!result || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude))
        return null;
    return {name: String(result.name ?? ''), latitude: result.latitude, longitude: result.longitude};
}

/**
 * @param {Place} place
 * @param {'celsius' | 'fahrenheit'} units
 * @returns {string}
 */
export function buildForecastUrl(place, units) {
    const params = toQuery({
        latitude: String(place.latitude),
        longitude: String(place.longitude),
        current: 'temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m',
        hourly: 'temperature_2m,weather_code,is_day',
        daily: 'temperature_2m_max,temperature_2m_min',
        timezone: 'auto',
        forecast_days: '2',
        temperature_unit: units === 'fahrenheit' ? 'fahrenheit' : 'celsius',
    });
    return `${FORECAST_ENDPOINT}?${params}`;
}

/**
 * Pagina web con la prevision de varios dias de un lugar. Se abre al pulsar
 * el widget cuando no esta instalada ninguna aplicacion del tiempo (Ubuntu
 * no trae GNOME Tiempo de serie).
 *
 * @param {Place | null} place
 * @returns {string | null} Null si el lugar no tiene coordenadas validas.
 *
 * Example:
 *     buildForecastPageUrl({name: 'Madrid', latitude: 40.4168, longitude: -3.7038})
 *     // 'https://www.yr.no/en/forecast/daily-table/40.4168,-3.7038'
 */
export function buildForecastPageUrl(place) {
    const latitude = place?.latitude;
    const longitude = place?.longitude;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
        return null;
    // Redondear evita URL larguisimas y 4 decimales (unos 11 m) sobran.
    const point = [latitude, longitude].map(value => Number(value.toFixed(FORECAST_PAGE_DECIMALS)));
    return `${FORECAST_PAGE_ENDPOINT}/${point.join(',')}`;
}

/**
 * @typedef {object} Forecast
 * @property {{temperature: number, code: number, isDay: boolean, apparentTemperature: number | null,
 *     humidity: number | null, windSpeed: number | null}} current - Los tres ultimos son
 *     null si la respuesta no los trae; el viento va en km/h.
 * @property {{max: number, min: number}} today
 * @property {Array<{time: string, temperature: number, code: number, isDay: boolean}>} hourly
 */

/**
 * Extrae lo que pinta el widget. Las horas son locales de la ubicacion
 * (`timezone=auto`) en formato `YYYY-MM-DDTHH:MM`, por eso se comparan
 * como texto con la hora actual de la propia respuesta.
 *
 * @param {object} json - Respuesta de la API de prevision.
 * @param {number} hourlyCount - Horas siguientes a devolver.
 * @returns {Forecast}
 * @throws {Error} Si la respuesta no tiene los campos esperados.
 */
export function parseForecast(json, hourlyCount) {
    const current = json?.current;
    const hourly = json?.hourly;
    const daily = json?.daily;
    if (!current || !hourly?.time || !daily?.temperature_2m_max)
        throw new Error('Respuesta del tiempo incompleta');

    const nowHour = String(current.time ?? '').slice(0, 13);
    const start = Math.max(0, hourly.time.findIndex(time => time.slice(0, 13) > nowHour));
    const hours = [];
    for (let index = start; index < hourly.time.length && hours.length < hourlyCount; index++) {
        hours.push({
            time: hourly.time[index].slice(11, 16),
            temperature: hourly.temperature_2m[index],
            code: hourly.weather_code[index],
            isDay: hourly.is_day?.[index] !== 0,
        });
    }

    return {
        current: {
            temperature: current.temperature_2m,
            code: current.weather_code,
            isDay: current.is_day !== 0,
            apparentTemperature: finiteOrNull(current.apparent_temperature),
            humidity: finiteOrNull(current.relative_humidity_2m),
            windSpeed: finiteOrNull(current.wind_speed_10m),
        },
        today: {max: daily.temperature_2m_max[0], min: daily.temperature_2m_min[0]},
        hourly: hours,
    };
}

/**
 * @param {unknown} value
 * @returns {number | null}
 */
function finiteOrNull(value) {
    return Number.isFinite(value) ? value : null;
}
