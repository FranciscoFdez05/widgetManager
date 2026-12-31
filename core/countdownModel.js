/**
 * Cuenta atras hasta una fecha. Modulo puro.
 */

const TARGET_PATTERN = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?$/;
const MS_PER_MINUTE = 60 * 1000;
const MINUTES_PER_DAY = 24 * 60;

/**
 * @param {string} value - `AAAA-MM-DD` con hora `HH:MM` opcional, en hora local.
 * @returns {{date: Date, hasTime: boolean} | null} Null si no es una fecha real.
 */
export function parseTarget(value) {
    const match = TARGET_PATTERN.exec(String(value ?? '').trim());
    if (!match)
        return null;
    const [year, month, day, hour, minute] = match.slice(1).map(part => Number(part ?? 0));
    const date = new Date(year, month - 1, day, hour, minute);
    // Date convierte 2026-02-31 en marzo en lugar de rechazarlo.
    const isReal = date.getMonth() === month - 1 && date.getDate() === day && hour < 24 && minute < 60;
    return isReal ? {date, hasTime: match[4] !== undefined} : null;
}

/**
 * Dias de calendario entre dos fechas, sin contar horas: manana es 1 aunque
 * falten veinte minutos. Se calcula en UTC para que los cambios de hora no
 * alteren el resultado.
 *
 * @param {Date} from
 * @param {Date} to
 * @returns {number} Negativo si `to` ya paso.
 */
export function calendarDays(from, to) {
    const utc = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.round((utc(to) - utc(from)) / (MINUTES_PER_DAY * MS_PER_MINUTE));
}

/**
 * @param {Date} now
 * @param {Date} target
 * @returns {{days: number, hours: number, minutes: number, past: boolean}} Tiempo
 *   restante, o transcurrido si `past`.
 */
export function remainingTime(now, target) {
    const difference = target.getTime() - now.getTime();
    const past = difference < 0;
    // Hacia arriba al esperar y hacia abajo al contar lo pasado, para no
    // mostrar cero un minuto antes de tiempo.
    const minutes = past ? Math.floor(-difference / MS_PER_MINUTE) : Math.ceil(difference / MS_PER_MINUTE);
    return {
        days: Math.floor(minutes / MINUTES_PER_DAY),
        hours: Math.floor((minutes % MINUTES_PER_DAY) / 60),
        minutes: minutes % 60,
        past,
    };
}
