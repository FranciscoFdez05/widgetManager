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
 * @param {string} hex - Color `#rrggbb`.
 * @returns {{red: number, green: number, blue: number}} Componentes 0..1, para Cairo.
 * @throws {RangeError} Si el color no tiene el formato esperado.
 */
export function hexToRgb(hex) {
    const match = HEX_COLOR.exec(hex);
    if (!match)
        throw new RangeError(`Color no valido: ${hex}`);
    const value = parseInt(match[1], 16);
    return {
        red: ((value >> 16) & 255) / 255,
        green: ((value >> 8) & 255) / 255,
        blue: (value & 255) / 255,
    };
}

/** Opacidad del borde en el estilo "contorno". */
const OUTLINE_ALPHA = 0.55;

/**
 * Fondo y borde segun el estilo de tarjeta. Sin fondo, el texto lleva una
 * sombra para seguir leyendose sobre fondos de pantalla claros.
 *
 * @param {Theme} theme
 * @param {string} cardStyle - `card`, `transparent` u `outline`.
 * @returns {Array<string>}
 */
function cardStyleDeclarations(theme, cardStyle) {
    switch (cardStyle) {
    case 'transparent':
        return ['background-color: transparent', 'text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6)'];
    case 'outline':
        return [
            'background-color: transparent',
            `border: 2px solid ${hexToRgba(theme.foregroundColor, OUTLINE_ALPHA)}`,
            'text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6)',
        ];
    default:
        return [`background-color: ${hexToRgba(theme.cardColor, theme.cardOpacity)}`];
    }
}

/**
 * CSS en linea para la tarjeta de un widget.
 *
 * @param {Theme} theme
 * @param {string} [cardStyle] - `card` (por defecto), `transparent` u `outline`.
 * @returns {string}
 */
export function buildCardStyle(theme, cardStyle = 'card') {
    const declarations = [
        ...cardStyleDeclarations(theme, cardStyle),
        `color: ${theme.foregroundColor}`,
        `border-radius: ${Math.round(theme.cornerRadius)}px`,
    ];
    if (theme.fontFamily)
        declarations.push(`font-family: "${theme.fontFamily}"`);
    return `${declarations.join('; ')};`;
}
