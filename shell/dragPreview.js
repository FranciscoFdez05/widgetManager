/**
 * Silueta que se dibuja mientras se mueve o redimensiona un widget: marca
 * donde quedara al soltarlo y, al redimensionar, su tamano. Si la posicion
 * no es valida (choca con otro widget) se pinta en rojo y al soltar el
 * widget vuelve a su sitio.
 */

import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';

export const DragPreview = GObject.registerClass(
class DragPreview extends St.Widget {
    _init() {
        super._init({
            style_class: 'wm-drag-preview',
            layout_manager: new Clutter.BinLayout(),
            reactive: false,
            visible: false,
        });
        this._label = new St.Label({
            style_class: 'wm-drag-preview-label',
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this.add_child(this._label);
        this.ownerId = null;
    }

    /**
     * @param {string} ownerId - Widget al que pertenece la silueta.
     * @param {{x: number, y: number, width: number, height: number}} rect - En coordenadas de la capa.
     * @param {string} label - Texto central; vacio para no mostrarlo.
     * @param {boolean} valid
     */
    showRect(ownerId, rect, label, valid) {
        this.ownerId = ownerId;
        this.set_position(rect.x, rect.y);
        this.set_size(rect.width, rect.height);
        this._label.text = label;
        this._label.visible = label !== '';
        if (valid)
            this.remove_style_pseudo_class('invalid');
        else
            this.add_style_pseudo_class('invalid');
        if (!this.visible) {
            // Encima de todos los marcos, incluido el que se arrastra.
            this.get_parent()?.set_child_above_sibling(this, null);
            this.show();
        }
    }

    hideRect() {
        this.ownerId = null;
        this.hide();
    }
});
