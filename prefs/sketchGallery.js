/**
 * Galeria de bocetos para preferencias: una rejilla de tarjetas con dibujo
 * y nombre. Sirve para elegir una opcion (diseno del menu, modelo de un
 * widget) o para lanzar una accion por tarjeta (anadir un widget).
 */

import Gdk from 'gi://Gdk';
import Gtk from 'gi://Gtk';

import {createSketchView} from './sketchView.js';

const GALLERY_CSS = `
.wm-sketch-tile { padding: 6px; border-radius: 12px; }
.wm-sketch-tile:checked { background-color: alpha(@accent_bg_color, 0.18); box-shadow: inset 0 0 0 2px @accent_bg_color; }
.wm-sketch-tile:checked label { color: @accent_color; font-weight: bold; }
`;

let cssInstalled = false;

/**
 * Registra una sola vez la hoja de estilo de las galerias en la pantalla.
 * Va en codigo y no en un fichero porque son tres reglas.
 */
function installCss() {
    const display = Gdk.Display.get_default();
    if (cssInstalled || !display)
        return;
    const provider = new Gtk.CssProvider();
    // load_from_string existe desde GTK 4.12; antes solo load_from_data.
    if (provider.load_from_string)
        provider.load_from_string(GALLERY_CSS);
    else
        provider.load_from_data(GALLERY_CSS, -1);
    Gtk.StyleContext.add_provider_for_display(display, provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
    cssInstalled = true;
}

/**
 * @typedef {object} GalleryItem
 * @property {string} id
 * @property {string} label
 * @property {import('../core/previewSketches.js').Sketch} sketch
 */

export class SketchGallery {
    /**
     * @param {object} params
     * @param {Array<GalleryItem>} params.items
     * @param {() => import('./sketchView.js').SketchPalette} params.getPalette
     * @param {{width: number, height: number}} params.tileSize - Tamano del dibujo.
     * @param {number} [params.maxPerLine]
     * @param {string} [params.selected] - Id elegido; si se pasa, la galeria es de seleccion.
     * @param {(id: string) => void} params.onChoose - Al elegir o pulsar una tarjeta.
     * @param {{settings: Gio.Settings, keys: Array<string>}} [params.watch] - Claves de
     *     color que obligan a redibujar.
     * @param {boolean} [params.allowNone] - Permite que no haya ninguna
     *     marcada, para repartir una misma eleccion entre varias galerias.
     */
    constructor({items, getPalette, tileSize, maxPerLine = 4, selected, onChoose, watch, allowNone = false}) {
        installCss();
        this._selectable = selected !== undefined;
        this._allowNone = allowNone;
        this._buttons = new Map();
        this._views = [];

        this.widget = new Gtk.FlowBox({
            selection_mode: Gtk.SelectionMode.NONE,
            homogeneous: true,
            min_children_per_line: 2,
            max_children_per_line: maxPerLine,
            column_spacing: 8,
            row_spacing: 8,
            margin_top: 8,
            margin_bottom: 8,
            margin_start: 8,
            margin_end: 8,
        });

        let groupLeader = null;
        for (const item of items) {
            const button = this._buildTile(item, getPalette, tileSize);
            if (this._selectable) {
                if (groupLeader)
                    button.set_group(groupLeader);
                groupLeader ??= button;
                button.connect('toggled', () => {
                    if (button.active && this._current !== item.id) {
                        this._current = item.id;
                        onChoose(item.id);
                    }
                });
            } else {
                button.connect('clicked', () => onChoose(item.id));
            }
            this._buttons.set(item.id, button);
            this.widget.append(button);
        }
        if (this._selectable)
            this.select(selected);
        if (watch)
            this._watch(watch.settings, watch.keys);
    }

    /**
     * Marca una tarjeta sin avisar a `onChoose` (para reflejar cambios
     * hechos desde fuera de la galeria).
     *
     * @param {string} id - Si no existe se marca la primera, o ninguna con `allowNone`.
     */
    select(id) {
        if (this._allowNone && !this._buttons.has(id)) {
            this._current = null;
            this._buttons.forEach(button => {
                button.active = false;
            });
            return;
        }
        const target = this._buttons.has(id) ? id : this._buttons.keys().next().value;
        if (target === undefined)
            return;
        // Se anota antes de activar para que el aviso de `toggled` no lo
        // tome por una eleccion del usuario.
        this._current = target;
        this._buttons.get(target).active = true;
    }

    /** Vuelve a dibujar los bocetos, por ejemplo tras cambiar los colores. */
    redraw() {
        this._views.forEach(view => view.queue_draw());
    }

    /**
     * @param {GalleryItem} item
     * @param {() => import('./sketchView.js').SketchPalette} getPalette
     * @param {{width: number, height: number}} tileSize
     * @returns {Gtk.ToggleButton | Gtk.Button}
     */
    _buildTile(item, getPalette, tileSize) {
        const view = createSketchView(item.sketch, getPalette, tileSize);
        this._views.push(view);
        const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, spacing: 6});
        content.append(view);
        content.append(new Gtk.Label({label: item.label, wrap: true, justify: Gtk.Justification.CENTER}));

        const ButtonClass = this._selectable ? Gtk.ToggleButton : Gtk.Button;
        return new ButtonClass({
            child: content,
            tooltip_text: item.label,
            css_classes: ['flat', 'wm-sketch-tile'],
        });
    }

    /**
     * @param {Gio.Settings} settings
     * @param {Array<string>} keys
     */
    _watch(settings, keys) {
        const handlerIds = keys.map(key => settings.connect(`changed::${key}`, () => this.redraw()));
        this.widget.connect('destroy', () => handlerIds.forEach(id => settings.disconnect(id)));
    }
}
