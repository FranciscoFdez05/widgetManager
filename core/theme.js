/**
 * Tema visual de los widgets: lectura desde ajustes y generacion de CSS
 * en linea para St. Modulo puro.
 */

const HEX_COLOR = /^#([0-9a-f]{6})$/i;

/**
 * @typedef {object} Theme
 * @property {string} cardColor - Color de fondo de la tarjeta, `#rrggbb`.
 * @property {number} cardOpacity - Opacidad del fondo, 0..1.
 * @property {string} foregroundColor - Color del texto, `#rrggbb`.
 * @property {string} accentColor - Color de acento, `#rrggbb`.
 * @property {number} cornerRadius - Radio de las esquinas en pixeles.
 * @property {string} fontFamily - Familia tipografica; vacia usa la del tema.
 */

/**
 * Valida un color `#rrggbb`.
 *
 * @param {string} value
 * @param {string} fallback - Valor si `value` no es valido.
 * @returns {string}
 */
export function normalizeHex(value, fallback) {
    return HEX_COLOR.test(value ?? '') ? value.toLowerCase() : fallback;
}

/**
 * @param {string} hex - Color `#rrggbb`.
 * @param {number} alpha - 0..1.
 * @returns {string} `rgba(r, g, b, a)`.
 * @throws {RangeError} Si el color no tiene el formato esperado.
 */
export function hexToRgba(hex, alpha) {
    const match = HEX_COLOR.exec(hex);
    if (!match)
        throw new RangeError(`Color no valido: ${hex}`);
    const value = parseInt(match[1], 16);
    const a = Math.min(Math.max(alpha, 0), 1);
    return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${a})`;
}

/**
 * Elimina caracteres que permitirian salir de la declaracion CSS.
 *
 * @param {string} family
 * @returns {string}
 */
export function sanitizeFontFamily(family) {
    return (family ?? '').replace(/[^\p{L}\p{N} _-]/gu, '').trim();
}

/**
 * Lee el tema global de la extension.
 *
 * @param {object} settings - Gio.Settings (o doble con get_string/get_double/get_int).
 * @returns {Theme}
 */
export function readTheme(settings) {
    return {
        cardColor: normalizeHex(settings.get_string('card-color'), '#1e1e22'),
        cardOpacity: settings.get_double('card-opacity'),
        foregroundColor: normalizeHex(settings.get_string('foreground-color'), '#ffffff'),
        accentColor: normalizeHex(settings.get_string('accent-color'), '#e0609a'),
        cornerRadius: settings.get_int('corner-radius'),
        fontFamily: sanitizeFontFamily(settings.get_string('font-family')),
    };
}

/**
 * Combina el tema global con el estilo propio de un widget.
 *
 * @param {Theme} theme
 * @param {{cardOpacity?: number, cornerRadius?: number}} [override]
 * @returns {Theme}
 */
export function mergeTheme(theme, override = {}) {
    return {...theme, ...override};
}

/**
 * CSS en linea para la tarjeta de un widget.
 *
 * @param {Theme} theme
 * @returns {string}
 */
export function buildCardStyle(theme) {
    const declarations = [
        `background-color: ${hexToRgba(theme.cardColor, theme.cardOpacity)}`,
        `color: ${theme.foregroundColor}`,
        `border-radius: ${Math.round(theme.cornerRadius)}px`,
    ];
    if (theme.fontFamily)
        declarations.push(`font-family: "${theme.fontFamily}"`);
    return `${declarations.join('; ')};`;
}
