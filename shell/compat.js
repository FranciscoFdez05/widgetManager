/**
 * Diferencias de API entre las versiones de GNOME Shell soportadas (45-50).
 *
 * Se centralizan aqui para que el resto del codigo no tenga que comprobar
 * versiones.
 */

import Clutter from 'gi://Clutter';
import Meta from 'gi://Meta';
import St from 'gi://St';

// GNOME 48 sustituye St.BoxLayout:vertical por :orientation y marca la
// primera como obsoleta; en 45-47 solo existe `vertical`.
const boxHasOrientation = 'orientation' in St.BoxLayout.prototype;

/**
 * Crea un St.BoxLayout con la orientacion indicada en cualquier version.
 *
 * @param {boolean} vertical
 * @param {object} [params] - Resto de propiedades de St.BoxLayout.
 * @returns {St.BoxLayout}
 */
export function makeBox(vertical, params = {}) {
    if (boxHasOrientation) {
        return new St.BoxLayout({
            ...params,
            orientation: vertical ? Clutter.Orientation.VERTICAL : Clutter.Orientation.HORIZONTAL,
        });
    }
    return new St.BoxLayout({...params, vertical});
}

/**
 * Crea un St.ScrollView vertical con su contenido. En GNOME 45 hay que
 * usar `add_actor`, que es el que enlaza las barras de desplazamiento con
 * el contenido; GNOME 46 lo elimina (Clutter.Container) y usa `child`.
 *
 * @param {St.BoxLayout} content - Debe implementar St.Scrollable.
 * @param {object} [params] - Resto de propiedades de St.ScrollView.
 * @returns {St.ScrollView}
 */
export function makeScrollView(content, params = {}) {
    const scrollView = new St.ScrollView({
        hscrollbar_policy: St.PolicyType.NEVER,
        vscrollbar_policy: St.PolicyType.AUTOMATIC,
        overlay_scrollbars: true,
        ...params,
    });
    if (typeof scrollView.add_actor === 'function')
        scrollView.add_actor(content);
    else
        scrollView.set_child(content);
    return scrollView;
}

// GNOME 47 renombra los cursores de Mutter a los nombres de CSS
// (NORTH_RESIZE pasa a N_RESIZE, MOVE_OR_RESIZE_WINDOW a MOVE). Las
// esquinas mantienen el nombre en todas las versiones.
const CURSOR_NAMES = Object.freeze({
    n: ['N_RESIZE', 'NORTH_RESIZE'],
    s: ['S_RESIZE', 'SOUTH_RESIZE'],
    e: ['E_RESIZE', 'EAST_RESIZE'],
    w: ['W_RESIZE', 'WEST_RESIZE'],
    ne: ['NE_RESIZE'],
    nw: ['NW_RESIZE'],
    se: ['SE_RESIZE'],
    sw: ['SW_RESIZE'],
    move: ['MOVE', 'MOVE_OR_RESIZE_WINDOW'],
});

/**
 * Cambia el cursor del puntero en cualquier version. Si el cursor no existe
 * en esta version se usa el normal, que es preferible a fallar.
 *
 * @param {keyof CURSOR_NAMES | 'default'} name - Tirador (n, se...), `move` o `default`.
 */
export function setPointerCursor(name) {
    const candidates = CURSOR_NAMES[name] ?? [];
    const cursor = candidates.map(candidate => Meta.Cursor[candidate])
        .find(value => value !== undefined) ?? Meta.Cursor.DEFAULT;
    // El cursor es solo una pista visual: sin esta API se redimensiona igual.
    if (typeof global.display.set_cursor === 'function')
        global.display.set_cursor(cursor);
}
