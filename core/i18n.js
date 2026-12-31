/**
 * Traduccion de los textos visibles. Modulo puro.
 *
 * El codigo esta escrito en espanol y ese texto es la clave. Los diccionarios
 * son modulos JS y no ficheros .mo para que `core/`, compartido por la shell
 * y las preferencias, pueda traducir sin importar GNOME y para no exigir
 * gettext al instalar.
 */

import {ENGLISH} from './locales/en.js';

const SOURCE_LANGUAGE = 'es';
/** Idiomas con diccionario. El ingles es tambien el de reserva. */
const DICTIONARIES = Object.freeze({en: ENGLISH});
const FALLBACK = 'en';

let dictionary = null;

/**
 * @param {ReadonlyArray<string>} names - Preferencias del usuario en orden,
 *   como las da `GLib.get_language_names()` (`es_ES.UTF-8`, `es`, `C`).
 * @returns {string} Codigo del idioma elegido.
 */
export function setLanguage(names) {
    const codes = names.map(name => name.split(/[_.@]/)[0].toLowerCase());
    const language = codes.find(code => code === SOURCE_LANGUAGE || Object.hasOwn(DICTIONARIES, code)) ?? FALLBACK;
    dictionary = language === SOURCE_LANGUAGE ? null : DICTIONARIES[language];
    return language;
}

/** @returns {boolean} True si se muestran los textos originales. */
export function isSpanish() {
    return dictionary === null;
}

/**
 * Traduce un texto. Como etiqueta de plantilla, los valores se sustituyen
 * por `{0}`, `{1}`... en la clave: _`Perfil "${name}" guardado` busca
 * `Perfil "{0}" guardado`.
 *
 * @param {string | TemplateStringsArray} source
 * @param {...unknown} values
 * @returns {string} El original si no hay traduccion.
 */
export function _(source, ...values) {
    if (typeof source === 'string')
        return lookup(source);
    const key = source.reduce((text, part, index) => `${text}{${index - 1}}${part}`);
    return lookup(key).replace(/\{(\d+)\}/g, (_match, index) => String(values[index]));
}

/**
 * @param {string} key
 * @returns {string}
 */
function lookup(key) {
    return dictionary !== null && Object.hasOwn(dictionary, key) ? dictionary[key] : key;
}

/**
 * Marca un texto de una constante de modulo, que se evalua antes de conocer
 * el idioma, para que los tests exijan su traduccion. Hay que pasarlo por
 * `_()` al usarlo.
 *
 * @param {string} source
 * @returns {string} El mismo texto.
 */
export function N_(source) {
    return source;
}
