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

// Bits de cada digito del reloj binario BCD: decenas y unidades de horas,
// minutos y segundos. Las decenas nunca pasan de 2 (horas) ni de 5.
const BINARY_DIGIT_BITS = Object.freeze([2, 4, 3, 4, 3, 4]);

/**
 * Columnas de un reloj binario BCD: un digito decimal por columna, con sus
 * bits de mayor a menor peso (arriba el mas alto, como se dibuja).
 *
 * @param {number} hours - 0..23.
 * @param {number} minutes - 0..59.
 * @param {number} seconds - 0..59.
 * @returns {Array<Array<boolean>>} Seis columnas; true = bit encendido.
 *
 * @example
 * binaryClockColumns(9, 5, 0)[1]; // => [true, false, false, true] (9 = 1001)
 */
export function binaryClockColumns(hours, minutes, seconds) {
    const digits = [hours, minutes, seconds].flatMap(value => [Math.floor(value / 10), value % 10]);
    return digits.map((digit, index) => {
        const bits = BINARY_DIGIT_BITS[index];
        return Array.from({length: bits}, (_, bit) => ((digit >> (bits - 1 - bit)) & 1) === 1);
    });
}

/**
 * Progreso del ano natural en hora local.
 *
 * @param {Date} date
 * @returns {{dayOfYear: number, daysInYear: number, fraction: number}} `dayOfYear`
 *   empieza en 1; `fraction` es la parte del ano ya transcurrida (0..1).
 */
export function yearProgress(date) {
    const year = date.getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);
    // Se cuentan dias naturales con Date.UTC para no fallar en los cambios
    // de hora, en los que un dia local no dura 24 horas.
    const dayMs = 24 * 60 * 60 * 1000;
    const dayOfYear = Math.round(
        (Date.UTC(year, date.getMonth(), date.getDate()) - Date.UTC(year, 0, 1)) / dayMs) + 1;
    const daysInYear = Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / dayMs);
    return {dayOfYear, daysInYear, fraction: clampFraction((date - start) / (end - start))};
}

/**
 * Anade una muestra a un historial de longitud fija sin modificar el original.
 *
 * @param {Array<number>} history
 * @param {number} value - Se acota a 0..1.
 * @param {number} limit - Muestras maximas que se conservan (las mas recientes).
 * @returns {Array<number>}
 * @throws {RangeError} Si `limit` no es un entero positivo.
 */
export function pushSample(history, value, limit) {
    if (!Number.isInteger(limit) || limit < 1)
        throw new RangeError(`Limite de historial no valido: ${limit}`);
    return [...history, clampFraction(value)].slice(-limit);
}
