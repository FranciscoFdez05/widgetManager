/**
 * Calculo local de salida y puesta del sol y de la fase lunar, sin red.
 * Modulo puro.
 *
 * Sol: ecuacion de salida del sol (algoritmo simplificado de la NOAA),
 * precision de un par de minutos en latitudes habitadas.
 * Luna: edad sobre el mes sinodico medio a partir de una luna nueva conocida,
 * precision de unas horas, suficiente para mostrar fase e iluminacion.
 */

const DAY_MS = 86400000;
const JULIAN_UNIX_EPOCH = 2440587.5;
const J2000 = 2451545.0;
const J2000_OFFSET = 0.0009;
const DEG = Math.PI / 180;
const SUN_ALTITUDE_DEG = -0.833; // Refraccion atmosferica + radio del disco solar.
const OBLIQUITY_DEG = 23.4397;

const SYNODIC_MONTH_DAYS = 29.530588853;
const REFERENCE_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14);

/**
 * @param {Date} date
 * @returns {number} Dia juliano.
 */
function toJulian(date) {
    return date.getTime() / DAY_MS + JULIAN_UNIX_EPOCH;
}

/**
 * @param {number} julian
 * @returns {Date}
 */
function fromJulian(julian) {
    return new Date(Math.round((julian - JULIAN_UNIX_EPOCH) * DAY_MS));
}

/**
 * @typedef {object} SunTimes
 * @property {Date | null} sunrise - Null en noche o dia polar.
 * @property {Date | null} sunset
 * @property {'normal' | 'polar-night' | 'midnight-sun'} kind
 */

/**
 * Salida y puesta del sol del dia (UTC) que contiene `date`.
 *
 * @param {Date} date
 * @param {number} latitude - Grados, positivo al norte.
 * @param {number} longitude - Grados, positivo al este.
 * @returns {SunTimes}
 * @throws {RangeError} Si las coordenadas no son validas.
 *
 * @example
 * sunTimes(new Date(Date.UTC(2026, 5, 21, 12)), 40.4168, -3.7038); // Madrid
 */
export function sunTimes(date, latitude, longitude) {
    if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180))
        throw new RangeError(`Coordenadas no validas: ${latitude}, ${longitude}`);

    // Formulacion con la longitud positiva al oeste (la del algoritmo original).
    const westLongitude = -longitude;
    const cycle = Math.round(toJulian(date) - J2000 - J2000_OFFSET - westLongitude / 360);
    const approxNoon = J2000 + J2000_OFFSET + westLongitude / 360 + cycle;
    const anomaly = (357.5291 + 0.98560028 * (approxNoon - J2000)) % 360;
    const anomalyRad = anomaly * DEG;
    const center = 1.9148 * Math.sin(anomalyRad) + 0.02 * Math.sin(2 * anomalyRad) +
        0.0003 * Math.sin(3 * anomalyRad);
    const eclipticLongitude = ((anomaly + center + 180 + 102.9372) % 360) * DEG;
    const transit = approxNoon + 0.0053 * Math.sin(anomalyRad) -
        0.0069 * Math.sin(2 * eclipticLongitude);

    const declination = Math.asin(Math.sin(eclipticLongitude) * Math.sin(OBLIQUITY_DEG * DEG));
    const latRad = latitude * DEG;
    const cosHourAngle = (Math.sin(SUN_ALTITUDE_DEG * DEG) - Math.sin(latRad) * Math.sin(declination)) /
        (Math.cos(latRad) * Math.cos(declination));

    if (cosHourAngle > 1)
        return {sunrise: null, sunset: null, kind: 'polar-night'};
    if (cosHourAngle < -1)
        return {sunrise: null, sunset: null, kind: 'midnight-sun'};

    const hourAngleDays = Math.acos(cosHourAngle) / DEG / 360;
    return {
        sunrise: fromJulian(transit - hourAngleDays),
        sunset: fromJulian(transit + hourAngleDays),
        kind: 'normal',
    };
}

/**
 * Proximo evento solar a partir de `now`, mirando hoy y manana.
 *
 * @param {Date} now
 * @param {number} latitude
 * @param {number} longitude
 * @returns {{type: 'sunrise' | 'sunset', at: Date} | null} Null si no hay
 *   salida ni puesta en los proximos dos dias (zonas polares).
 */
export function nextSunEvent(now, latitude, longitude) {
    for (let offset = 0; offset <= 2; offset++) {
        const day = new Date(now.getTime() + offset * DAY_MS);
        const times = sunTimes(day, latitude, longitude);
        const events = [['sunrise', times.sunrise], ['sunset', times.sunset]]
            .filter(([, at]) => at && at > now)
            .sort((a, b) => a[1] - b[1]);
        if (events.length > 0)
            return {type: events[0][0], at: events[0][1]};
    }
    return null;
}

/**
 * @typedef {object} MoonPhase
 * @property {number} ageDays - Dias desde la ultima luna nueva.
 * @property {number} illumination - Fraccion iluminada 0..1.
 * @property {number} cycleFraction - Parte del ciclo lunar transcurrida: 0 nueva, 0.5 llena.
 * @property {string} name
 */

const MOON_PHASE_NAMES = [
    'Luna nueva', 'Creciente', 'Cuarto creciente', 'Gibosa creciente',
    'Luna llena', 'Gibosa menguante', 'Cuarto menguante', 'Menguante',
];

/**
 * @param {Date} date
 * @returns {MoonPhase}
 */
export function moonPhase(date) {
    const days = (date.getTime() - REFERENCE_NEW_MOON_MS) / DAY_MS;
    const ageDays = ((days % SYNODIC_MONTH_DAYS) + SYNODIC_MONTH_DAYS) % SYNODIC_MONTH_DAYS;
    const angle = (ageDays / SYNODIC_MONTH_DAYS) * 2 * Math.PI;
    const illumination = (1 - Math.cos(angle)) / 2;
    const index = Math.round((ageDays / SYNODIC_MONTH_DAYS) * 8) % 8;
    return {ageDays, illumination, cycleFraction: ageDays / SYNODIC_MONTH_DAYS, name: MOON_PHASE_NAMES[index]};
}

/**
 * @param {number} milliseconds
 * @returns {string} Por ejemplo `5h 59m` o `12m`.
 */
export function formatCountdown(milliseconds) {
    const totalMinutes = Math.max(0, Math.round(milliseconds / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}
