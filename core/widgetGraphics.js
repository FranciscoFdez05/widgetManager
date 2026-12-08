/**
 * Calculos de los modelos graficos de los widgets (reloj analogico, arco
 * solar, anillos, rotacion de noticias). Modulo puro: el dibujo con Cairo
 * esta en `shell/drawing.js`.
 */

const FULL_TURN = 2 * Math.PI;

/**
 * Angulos de las agujas en radianes, medidos desde las 12 en sentido
 * horario. Las agujas avanzan de forma continua (la de las horas se mueve
 * con los minutos), como en un reloj real.
 *
 * @param {number} hours - 0..23.
 * @param {number} minutes - 0..59.
 * @param {number} seconds - 0..59.
 * @returns {{hour: number, minute: number, second: number}}
 *
 * @example
 * clockHandAngles(3, 0, 0).hour; // => Math.PI / 2
 */
export function clockHandAngles(hours, minutes, seconds) {
    return {
        hour: (((hours % 12) + minutes / 60) / 12) * FULL_TURN,
        minute: ((minutes + seconds / 60) / 60) * FULL_TURN,
        second: (seconds / 60) * FULL_TURN,
    };
}

/**
 * Fraccion del dia solar transcurrida (0 al salir el sol, 1 al ponerse).
 *
 * @param {Date} now
 * @param {Date | null} sunrise
 * @param {Date | null} sunset
 * @returns {number | null} Null si no hay salida o puesta (noche o dia polar).
 *   Fuera del dia solar devuelve 0 o 1.
 */
export function dayProgress(now, sunrise, sunset) {
    if (!sunrise || !sunset || sunset <= sunrise)
        return null;
    const fraction = (now - sunrise) / (sunset - sunrise);
    return Math.min(Math.max(fraction, 0), 1);
}

/**
 * Fraccion acotada a 0..1; los valores no numericos cuentan como 0.
 *
 * @param {number} value
 * @returns {number}
 */
export function clampFraction(value) {
    return Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
}

/**
 * Siguiente indice en una lista circular.
 *
 * @param {number} index
 * @param {number} length
 * @returns {number} 0 si la lista esta vacia.
 */
export function nextIndex(index, length) {
    return length > 0 ? (index + 1) % length : 0;
}
