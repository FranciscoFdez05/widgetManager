/**
 * Utilidades del reloj mundial. Modulo puro.
 */

// Identificadores IANA: `UTC` o segmentos separados por `/` (Europe/Madrid,
// America/Argentina/Buenos_Aires, Etc/GMT+3).
const ZONE_ID = /^(UTC|[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)+)$/;

/**
 * @param {string} value - Zonas separadas por comas o espacios.
 * @param {number} [limit] - Numero maximo de zonas.
 * @returns {Array<string>} Identificadores con formato valido, sin duplicados.
 */
export function parseZoneList(value, limit = 6) {
    const zones = (value ?? '').split(/[\s,]+/).filter(zone => ZONE_ID.test(zone));
    return [...new Set(zones)].slice(0, limit);
}

/**
 * @param {string} zoneId
 * @returns {string} Nombre de ciudad legible (`America/New_York` -> `New York`).
 */
export function zoneLabel(zoneId) {
    return zoneId.split('/').pop().replace(/_/g, ' ');
}

/**
 * Diferencia de dia natural entre dos fechas `YYYY-MM-DD`.
 *
 * @param {string} zoneDate
 * @param {string} localDate
 * @returns {string} `+1`, `-1` o cadena vacia si es el mismo dia.
 */
export function dayOffsetLabel(zoneDate, localDate) {
    if (zoneDate === localDate)
        return '';
    return zoneDate > localDate ? '+1' : '-1';
}

// Franja que se considera de dia para el icono del modelo "Dia y noche".
// Es una aproximacion fija: la salida y puesta real dependen de la latitud,
// que el reloj mundial no conoce.
const DAY_START_HOUR = 7;
const NIGHT_START_HOUR = 20;

/**
 * @param {number} hour - Hora local de la zona, 0..23.
 * @returns {boolean} True entre las 7:00 y las 19:59.
 */
export function isDaytime(hour) {
    return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR;
}
