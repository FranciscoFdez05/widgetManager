/**
 * Diferencias de API entre las versiones de GNOME Shell soportadas (45-50).
 *
 * Se centralizan aqui para que el resto del codigo no tenga que comprobar
 * versiones.
 */

import Clutter from 'gi://Clutter';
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
