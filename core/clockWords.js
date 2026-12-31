/**
 * Hora en palabras, en espanol o en ingles, para el modelo "En palabras" del reloj.
 * Modulo puro.
 */

import {isSpanish} from './i18n.js';

const HOUR_WORDS = Object.freeze([
    'doce', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis',
    'siete', 'ocho', 'nueve', 'diez', 'once',
]);

// Indice = minutos / 5 redondeados. De 35 en adelante se dice "menos" y la
// hora siguiente, como se habla.
const MINUTE_WORDS = Object.freeze([
    '', 'y cinco', 'y diez', 'y cuarto', 'y veinte', 'y veinticinco', 'y media',
    'menos veinticinco', 'menos veinte', 'menos cuarto', 'menos diez', 'menos cinco',
]);
const FIRST_MINUS_INDEX = 7;

const ENGLISH_HOURS = Object.freeze([
    'twelve', 'one', 'two', 'three', 'four', 'five', 'six',
    'seven', 'eight', 'nine', 'ten', 'eleven',
]);
const ENGLISH_MINUTES = Object.freeze([
    '', 'five past', 'ten past', 'quarter past', 'twenty past', 'twenty-five past', 'half past',
    'twenty-five to', 'twenty to', 'quarter to', 'ten to', 'five to',
]);

/**
 * @param {number} hours - 0..23.
 * @param {number} minutes - 0..59.
 * @returns {string} La hora redondeada a cinco minutos, por ejemplo
 *   `Son las tres y cuarto` o `Es la una menos diez`.
 * @throws {RangeError} Si la hora o los minutos estan fuera de rango.
 *
 * @example
 * timeInWords(14, 58); // => 'Son las tres'
 */
export function timeInWords(hours, minutes) {
    if (!Number.isInteger(hours) || hours < 0 || hours > 23)
        throw new RangeError(`Hora no valida: ${hours}`);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59)
        throw new RangeError(`Minutos no validos: ${minutes}`);

    let slot = Math.round(minutes / 5);
    let hour = hours;
    // A partir de :58 se redondea a la hora en punto siguiente.
    if (slot === 12) {
        slot = 0;
        hour += 1;
    }
    if (slot >= FIRST_MINUS_INDEX)
        hour += 1;
    const hourIndex = hour % 12;
    if (!isSpanish())
        return ['It is', ENGLISH_MINUTES[slot], ENGLISH_HOURS[hourIndex]].filter(Boolean).join(' ');
    const prefix = hourIndex === 1 ? 'Es la' : 'Son las';
    return [prefix, HOUR_WORDS[hourIndex], MINUTE_WORDS[slot]].filter(Boolean).join(' ');
}
