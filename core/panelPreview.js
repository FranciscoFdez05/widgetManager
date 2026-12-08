/**
 * Logica de la vista previa de la barra superior en las preferencias:
 * que elementos aparecen y en que caja, el formato del reloj y el CSS de
 * GTK que imita el estilo que la extension aplica en GNOME Shell. Modulo
 * puro, sin dependencias de GTK, para poder probarlo con Node.
 */

import {effectivePanelOpacity} from './shellStyles.js';
import {hexToRgba} from './theme.js';

/** Altura de la barra cuando `topbar-height` es 0 (la del tema Yaru/Adwaita). */
export const THEME_PANEL_HEIGHT = 32;

/** Fondo de la barra del tema, usado cuando la personalizacion esta desactivada. */
const THEME_PANEL_BACKGROUND = 'rgba(0, 0, 0, 1)';

/**
 * Elementos de la barra que la vista previa sabe dibujar.
 *
 * @enum {string}
 */
export const PreviewItem = Object.freeze({
    APP_MENU: 'appMenu',
    ACTIVITIES: 'activities',
    CLOCK: 'clock',
    A11Y: 'a11y',
    KEYBOARD: 'keyboard',
    QUICK_SETTINGS: 'quickSettings',
});

/**
 * @typedef {object} PreviewContent
 * @property {boolean} customized - `topbar-enabled`: si es falso se muestra todo, como el tema.
 * @property {boolean} showActivities
 * @property {boolean} showClock
 * @property {string} clockPosition - `left`, `center` o `right`.
 * @property {boolean} showA11y
 * @property {boolean} showKeyboard
 * @property {boolean} showQuickSettings
 * @property {boolean} appMenuEnabled
 * @property {string} appMenuPosition - `left`, `center` o `right`.
 */

/**
 * @typedef {object} PreviewLayout
 * @property {Array<string>} left
 * @property {Array<string>} center
 * @property {Array<string>} right
 */

/**
 * @param {object} settings - Gio.Settings de la extension o un doble.
 * @returns {PreviewContent}
 */
export function readPreviewContent(settings) {
    return {
        customized: settings.get_boolean('topbar-enabled'),
        showActivities: settings.get_boolean('topbar-show-activities'),
        showClock: settings.get_boolean('topbar-show-clock'),
        clockPosition: settings.get_string('topbar-clock-position'),
        showA11y: settings.get_boolean('topbar-show-a11y'),
        showKeyboard: settings.get_boolean('topbar-show-keyboard'),
        showQuickSettings: settings.get_boolean('topbar-show-quick-settings'),
        appMenuEnabled: settings.get_boolean('appmenu-enabled'),
        appMenuPosition: settings.get_string('appmenu-position'),
    };
}

/**
 * Reparte los elementos visibles entre las tres cajas de la barra con el
 * mismo orden que producen los controladores de la extension: el menu de
 * aplicaciones entra en la posicion 0 de su caja y el reloj se coloca al
 * final de la caja izquierda o al principio de la derecha.
 *
 * @param {PreviewContent} content
 * @returns {PreviewLayout}
 */
export function buildPreviewLayout(content) {
    // Sin personalizar, la extension no oculta ni mueve nada.
    const visible = key => !content.customized || content[key];
    const clockPosition = content.customized ? content.clockPosition : 'center';
    const layout = {left: [], center: [], right: []};

    if (visible('showActivities'))
        layout.left.push(PreviewItem.ACTIVITIES);
    if (visible('showA11y'))
        layout.right.push(PreviewItem.A11Y);
    if (visible('showKeyboard'))
        layout.right.push(PreviewItem.KEYBOARD);
    if (visible('showQuickSettings'))
        layout.right.push(PreviewItem.QUICK_SETTINGS);

    if (visible('showClock')) {
        const box = layout[clockPosition] ?? layout.center;
        if (box === layout.right)
            box.unshift(PreviewItem.CLOCK);
        else
            box.push(PreviewItem.CLOCK);
    }
    if (content.appMenuEnabled)
        (layout[content.appMenuPosition] ?? layout.left).unshift(PreviewItem.APP_MENU);
    return layout;
}

/**
 * Formato `strftime` del reloj de GNOME segun las claves de
 * `org.gnome.desktop.interface`.
 *
 * @param {{weekday: boolean, date: boolean, seconds: boolean, hour24: boolean}} options
 * @returns {string}
 * @example
 * clockFormat({weekday: true, date: true, seconds: false, hour24: true}); // '%a %e %b  %H:%M'
 */
export function clockFormat({weekday, date, seconds, hour24}) {
    const datePart = [weekday ? '%a' : '', date ? '%e %b' : ''].filter(Boolean).join(' ');
    const timePart = `${hour24 ? '%H' : '%l'}:%M${seconds ? ':%S' : ''}${hour24 ? '' : ' %p'}`;
    // GNOME separa fecha y hora con dos espacios.
    return datePart ? `${datePart}  ${timePart}` : timePart;
}

/**
 * CSS de GTK para la barra de la vista previa. Reproduce `buildPanelStyle`
 * con propiedades que GTK entiende (`min-height` en lugar de `height`).
 *
 * @param {import('./shellStyles.js').PanelOptions | null} options - Null si la personalizacion esta desactivada.
 * @param {boolean} windowTouching - Si se simula una ventana tocando la barra.
 * @returns {string} Declaraciones sin selector.
 */
export function buildPreviewBarDeclarations(options, windowTouching) {
    if (!options)
        return `background-color: ${THEME_PANEL_BACKGROUND}; border-radius: 0; min-height: ${THEME_PANEL_HEIGHT}px;`;

    const floating = options.style === 'floating';
    const declarations = [
        `background-color: ${hexToRgba(options.color, effectivePanelOpacity(options, windowTouching))}`,
        `min-height: ${previewBarHeight(options)}px`,
        `border-radius: ${floating ? Math.round(options.radius) : 0}px`,
    ];
    if (floating && options.borderWidth > 0) {
        declarations.push(
            `border: ${Math.round(options.borderWidth)}px solid ${hexToRgba(options.borderColor, options.borderOpacity)}`);
    } else {
        declarations.push('border: none');
    }
    declarations.push(floating && options.shadow ? 'box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4)' : 'box-shadow: none');
    return `${declarations.join('; ')};`;
}

/**
 * @param {import('./shellStyles.js').PanelOptions | null} options
 * @returns {number} Altura de la barra en pixeles.
 */
export function previewBarHeight(options) {
    return options?.height > 0 ? Math.round(options.height) : THEME_PANEL_HEIGHT;
}

/**
 * Separacion de la barra con los bordes de la pantalla.
 *
 * @param {import('./shellStyles.js').PanelOptions | null} options
 * @returns {number} Pixeles; 0 si la barra va pegada.
 */
export function previewBarMargin(options) {
    return options?.style === 'floating' ? Math.round(options.margin) : 0;
}
