/**
 * Hoja de estilos que Widget Manager superpone al Ubuntu Dock para lo que
 * el dock no permite configurar: separarlo del borde de la pantalla y
 * cambiar el icono del boton de mostrar aplicaciones. Modulo puro.
 *
 * Se usa CSS en lugar de modificar los actores porque el dock los vuelve a
 * crear al cambiar sus ajustes o los monitores; una hoja de estilos cargada
 * en el tema se aplica tambien a los actores nuevos.
 */

/** Clases de posicion que el dock pone en su contenedor y el margen que le corresponde. */
const DOCK_SIDES = Object.freeze({
    bottom: 'margin-bottom',
    top: 'margin-top',
    left: 'margin-left',
    right: 'margin-right',
});

/** Margen maximo admitido, igual que el rango de la clave `dock-margin`. */
export const MAX_DOCK_MARGIN = 64;

/**
 * El prefijo `#uiGroup` sube la especificidad por encima de las reglas del
 * propio dock, que usan `#dashtodockContainer`, sin depender del orden en
 * que se cargan las hojas de estilos.
 */
const CONTAINER_SELECTOR = '#uiGroup #dashtodockContainer';

/**
 * @typedef {object} DockOptions
 * @property {number} margin - Separacion con el borde en pixeles; 0 lo deja pegado.
 * @property {string} showAppsIcon - Nombre de icono del tema o ruta a una imagen; vacio = el del tema.
 */

/**
 * @param {object} settings - Gio.Settings o doble con get_int/get_string.
 * @returns {DockOptions}
 */
export function readDockOptions(settings) {
    const margin = Math.round(settings.get_int('dock-margin'));
    return {
        margin: Math.min(Math.max(margin, 0), MAX_DOCK_MARGIN),
        showAppsIcon: settings.get_string('dock-show-apps-icon').trim(),
    };
}

/**
 * Indica si el valor del icono es una ruta o URI de archivo y no un nombre
 * de icono del tema.
 *
 * @param {string} value
 * @returns {boolean}
 */
export function isIconPath(value) {
    return value.startsWith('/') || value.startsWith('~/') || value.startsWith('file://');
}

/**
 * Una URI que se incrusta en `url("...")` no puede cerrar la cadena ni
 * romper la linea; `Gio.File.get_uri()` ya codifica esos caracteres, pero
 * se comprueba por si llega de otro origen.
 *
 * @param {string} uri
 * @returns {boolean}
 */
export function isSafeCssUri(uri) {
    return uri.startsWith('file://') && !/["'\\()\s]/.test(uri);
}

/**
 * Genera la hoja de estilos del dock.
 *
 * El margen se aplica a `#dash` en el lado del borde: el contenedor del
 * dock crece con el margen y, como es el que reserva espacio en pantalla,
 * las ventanas maximizadas respetan tambien el hueco.
 *
 * El icono propio se pinta como fondo del icono original y este se vuelve
 * transparente; asi sobrevive a que el dock recree el icono al cambiar de
 * tamano.
 *
 * @param {object} params
 * @param {number} params.margin - Pixeles; 0 no genera reglas de margen.
 * @param {string | null} params.iconUri - URI `file://` de la imagen o null para el icono del tema.
 * @returns {string} CSS; vacio si no hay nada que cambiar.
 *
 * @example
 * buildDockStylesheet({margin: 12, iconUri: 'file:///home/ana/logo.svg'});
 */
export function buildDockStylesheet({margin, iconUri}) {
    const rules = [];
    const pixels = Math.min(Math.max(Math.round(margin), 0), MAX_DOCK_MARGIN);
    if (pixels > 0) {
        for (const [side, property] of Object.entries(DOCK_SIDES))
            rules.push(`${CONTAINER_SELECTOR}.${side} #dash { ${property}: ${pixels}px; }`);
    }
    if (iconUri && isSafeCssUri(iconUri)) {
        rules.push([
            `${CONTAINER_SELECTOR} .show-apps-icon {`,
            '  color: transparent;',
            `  background-image: url("${iconUri}");`,
            '  background-size: contain;',
            '}',
        ].join('\n'));
    }
    return rules.length > 0 ? `${rules.join('\n')}\n` : '';
}
