/**
 * Boton de la barra superior que abre el menu de aplicaciones.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {buildMenuStyle} from '../../core/shellStyles.js';
import {makeBox} from '../compat.js';
import {createMenuLayout} from './menuLayouts.js';

const FALLBACK_ICON = 'view-app-grid-symbolic';

export const AppMenuButton = GObject.registerClass(
class AppMenuButton extends PanelMenu.Button {
    /**
     * @param {object} params
     * @param {import('./appCatalog.js').AppCatalog} params.catalog
     * @param {ReturnType<import('../../core/appMenuModel.js').readMenuOptions>} params.options
     * @param {import('../../core/shellStyles.js').MenuTheme} params.theme
     */
    _init({catalog, options, theme}) {
        super._init(0.5, 'Menu de aplicaciones', false);
        this._focusIdleId = 0;

        this.add_child(buildButtonContent(options));

        this.menu.actor.add_style_class_name('wm-app-menu');
        this.menu.box.set_style(buildMenuStyle(theme));
        this._layout = createMenuLayout(options.layout, {
            catalog,
            options,
            close: () => this.menu.close(),
        });
        this.menu.box.add_child(this._layout.actor);

        this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen)
                this._onOpen();
        });
        this.connect('destroy', () => this._cancelFocus());
    }

    _onOpen() {
        this._layout.refresh();
        // El gestor de menus coloca el foco tras emitir la senal; se espera
        // a que termine para que el buscador reciba lo que se escriba.
        this._cancelFocus();
        this._focusIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._focusIdleId = 0;
            this._layout.searchEntry.grab_key_focus();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelFocus() {
        if (this._focusIdleId) {
            GLib.source_remove(this._focusIdleId);
            this._focusIdleId = 0;
        }
    }
});

/**
 * @param {{showIcon: boolean, icon: string, label: string}} options
 * @returns {St.BoxLayout}
 */
function buildButtonContent({showIcon, icon, label}) {
    const box = makeBox(false, {style_class: 'panel-status-menu-box'});
    // Sin icono ni texto el boton seria invisible: se fuerza el icono.
    if (showIcon || !label)
        box.add_child(new St.Icon({gicon: resolveIcon(icon), style_class: 'system-status-icon'}));
    if (label)
        box.add_child(new St.Label({text: label, y_align: Clutter.ActorAlign.CENTER}));
    return box;
}

/**
 * Acepta un nombre de icono del tema o una ruta a una imagen.
 *
 * @param {string} value
 * @returns {Gio.Icon}
 */
function resolveIcon(value) {
    if (!value)
        return Gio.ThemedIcon.new(FALLBACK_ICON);
    try {
        return Gio.icon_new_for_string(value);
    } catch (error) {
        console.warn(`[widget-manager] Icono no valido "${value}": ${error.message}`);
        return Gio.ThemedIcon.new(FALLBACK_ICON);
    }
}
