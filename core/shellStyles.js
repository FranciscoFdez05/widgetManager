/**
 * Estilos en linea de la barra superior y del menu de aplicaciones, y la
 * regla que decide si una ventana toca la barra. Modulo puro.
 */

import {hexToRgba, normalizeHex} from './theme.js';

/** Estilos de la barra superior. */
export const PANEL_STYLES = Object.freeze(['docked', 'floating']);

/** Pixeles de tolerancia para considerar que una ventana toca la barra. */
export const PANEL_TOUCH_THRESHOLD = 4;

/**
 * @typedef {object} PanelOptions
 * @property {string} style - `docked` o `floating`.
 * @property {string} color - `#rrggbb`.
 * @property {number} opacity - Opacidad sin ventanas cerca, 0..1.
 * @property {boolean} dynamicOpacity - Cambiar la opacidad si una ventana toca la barra.
 * @property {number} windowOpacity - Opacidad con una ventana tocando la barra, 0..1.
 * @property {number} height - Altura en pixeles; 0 usa la del tema.
 * @property {number} margin - Separacion con los bordes en modo bloque.
 * @property {number} radius - Radio de las esquinas en modo bloque.
 * @property {number} borderWidth - Grosor del borde en modo bloque; 0 sin borde.
 * @property {string} borderColor - `#rrggbb`.
 * @property {number} borderOpacity - 0..1.
 * @property {boolean} shadow - Sombra en modo bloque.
 */

/**
 * @param {object} settings - Gio.Settings o doble con get_string/get_double/get_int/get_boolean.
 * @returns {PanelOptions}
 */
export function readPanelOptions(settings) {
    const style = settings.get_string('topbar-style');
    return {
        style: PANEL_STYLES.includes(style) ? style : 'docked',
        color: normalizeHex(settings.get_string('topbar-color'), '#000000'),
        opacity: settings.get_double('topbar-opacity'),
        dynamicOpacity: settings.get_boolean('topbar-dynamic-opacity'),
        windowOpacity: settings.get_double('topbar-window-opacity'),
        height: settings.get_int('topbar-height'),
        margin: settings.get_int('topbar-margin'),
        radius: settings.get_int('topbar-radius'),
        borderWidth: settings.get_int('topbar-border-width'),
        borderColor: normalizeHex(settings.get_string('topbar-border-color'), '#ffffff'),
        borderOpacity: settings.get_double('topbar-border-opacity'),
        shadow: settings.get_boolean('topbar-shadow'),
    };
}

/**
 * Opacidad efectiva segun haya o no una ventana tocando la barra.
 *
 * @param {PanelOptions} options
 * @param {boolean} windowTouching
 * @returns {number}
 */
export function effectivePanelOpacity(options, windowTouching) {
    return options.dynamicOpacity && windowTouching ? options.windowOpacity : options.opacity;
}

/**
 * CSS en linea para `Main.panel`.
 *
 * @param {PanelOptions} options
 * @param {boolean} [windowTouching]
 * @returns {string}
 */
export function buildPanelStyle(options, windowTouching = false) {
    const declarations = [
        `background-color: ${hexToRgba(options.color, effectivePanelOpacity(options, windowTouching))}`,
    ];
    if (options.height > 0)
        declarations.push(`height: ${Math.round(options.height)}px`);
    if (options.style === 'floating') {
        declarations.push(`border-radius: ${Math.round(options.radius)}px`);
        if (options.borderWidth > 0) {
            declarations.push(
                `border: ${Math.round(options.borderWidth)}px solid ${hexToRgba(options.borderColor, options.borderOpacity)}`);
        }
        if (options.shadow)
            declarations.push('box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4)');
    }
    return `${declarations.join('; ')};`;
}

/**
 * CSS en linea para la caja que contiene la barra (`panelBox`). En modo
 * bloque el relleno separa la barra de los bordes; como la caja reserva su
 * espacio en pantalla, las ventanas maximizadas respetan el hueco.
 *
 * @param {PanelOptions} options
 * @returns {string} Vacio en modo pegado.
 */
export function buildPanelBoxStyle(options) {
    if (options.style !== 'floating')
        return '';
    const margin = Math.round(options.margin);
    return `padding: ${margin}px ${margin}px 0 ${margin}px;`;
}

/**
 * @param {{y: number}} rect - Rectangulo de la ventana en coordenadas de pantalla.
 * @param {number} panelBottom - Borde inferior de la barra en coordenadas de pantalla.
 * @param {number} [threshold]
 * @returns {boolean}
 */
export function isTouchingPanel(rect, panelBottom, threshold = PANEL_TOUCH_THRESHOLD) {
    return rect.y <= panelBottom + threshold;
}

/**
 * Elementos de la barra que pueden llevar fondo propio ("isla"). Los
 * valores coinciden con los de `PreviewItem` en core/panelPreview.js.
 */
export const ISLAND_ITEMS = Object.freeze(['appMenu', 'activities', 'clock', 'keyboard', 'a11y', 'quickSettings']);

/**
 * @typedef {object} IslandOptions
 * @property {Set<string>} items - Elementos con isla, solo valores de ISLAND_ITEMS.
 * @property {string} color - `#rrggbb`.
 * @property {number} opacity - 0..1.
 * @property {number} radius - Pixeles.
 */

/**
 * @param {object} settings - Gio.Settings o doble con get_strv/get_string/get_double/get_int.
 * @returns {IslandOptions}
 */
export function readIslandOptions(settings) {
    const items = settings.get_strv('topbar-island-items').filter(item => ISLAND_ITEMS.includes(item));
    return {
        items: new Set(items),
        color: normalizeHex(settings.get_string('topbar-island-color'), '#ffffff'),
        opacity: settings.get_double('topbar-island-opacity'),
        radius: settings.get_int('topbar-island-radius'),
    };
}

/**
 * CSS en linea del fondo de una isla. Vale tanto para St como para GTK.
 *
 * @param {IslandOptions} options
 * @returns {string}
 */
export function buildIslandStyle(options) {
    return `background-color: ${hexToRgba(options.color, options.opacity)}; ` +
        `border-radius: ${Math.round(options.radius)}px;`;
}

/**
 * Lista de islas con un elemento anadido o quitado, en el orden canonico
 * de ISLAND_ITEMS para que el valor guardado sea estable.
 *
 * @param {Array<string>} current - Valor actual de `topbar-island-items`.
 * @param {string} item
 * @param {boolean} enabled
 * @returns {Array<string>}
 */
export function toggleIslandItem(current, item, enabled) {
    const items = new Set(current);
    if (enabled)
        items.add(item);
    else
        items.delete(item);
    return ISLAND_ITEMS.filter(candidate => items.has(candidate));
}

/**
 * @typedef {object} MenuTheme
 * @property {string} backgroundColor - `#rrggbb`.
 * @property {number} opacity - 0..1.
 * @property {string} foregroundColor - `#rrggbb`.
 * @property {number} radius - Pixeles.
 */

/**
 * @param {object} settings
 * @returns {MenuTheme}
 */
export function readMenuTheme(settings) {
    return {
        backgroundColor: normalizeHex(settings.get_string('appmenu-background-color'), '#1e1e22'),
        opacity: settings.get_double('appmenu-opacity'),
        foregroundColor: normalizeHex(settings.get_string('appmenu-foreground-color'), '#ffffff'),
        radius: settings.get_int('appmenu-radius'),
    };
}

/**
 * CSS en linea para la caja del menu emergente.
 *
 * @param {MenuTheme} theme
 * @returns {string}
 */
export function buildMenuStyle(theme) {
    return [
        `background-color: ${hexToRgba(theme.backgroundColor, theme.opacity)}`,
        `color: ${theme.foregroundColor}`,
        `border-radius: ${Math.round(theme.radius)}px`,
    ].join('; ').concat(';');
}
