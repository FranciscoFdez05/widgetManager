/**
 * Ciclo de vida del menu de aplicaciones: crea el boton en la barra segun
 * los ajustes, lo recrea cuando cambian y registra el atajo de teclado.
 */

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {readMenuOptions} from '../../core/appMenuModel.js';
import {readMenuTheme} from '../../core/shellStyles.js';
import {AppCatalog} from './appCatalog.js';
import {AppMenuButton} from './appMenuButton.js';

/** Nombre del boton en Main.panel.statusArea. */
const STATUS_AREA_ROLE = 'widget-manager-app-menu';
const TOGGLE_KEYBINDING = 'appmenu-toggle';

export class AppMenuController {
    /**
     * @param {object} settings - Gio.Settings de la extension.
     */
    constructor(settings) {
        this._settings = settings;
        this._catalog = null;
        this._button = null;
        this._keybindingAdded = false;
        this._handlerId = 0;
    }

    enable() {
        this._catalog = new AppCatalog();
        this._handlerId = this._settings.connect('changed', (_settings, key) => {
            // El atajo lo gestiona la propia shell al cambiar la clave.
            if (key.startsWith('appmenu-') && key !== TOGGLE_KEYBINDING)
                this._rebuild();
        });
        this._rebuild();
    }

    disable() {
        if (this._handlerId) {
            this._settings.disconnect(this._handlerId);
            this._handlerId = 0;
        }
        this._removeButton();
        this._catalog?.destroy();
        this._catalog = null;
    }

    _rebuild() {
        this._removeButton();
        if (!this._settings.get_boolean('appmenu-enabled'))
            return;

        const options = readMenuOptions(this._settings);
        this._button = new AppMenuButton({
            catalog: this._catalog,
            options,
            theme: readMenuTheme(this._settings),
        });
        Main.panel.addToStatusArea(STATUS_AREA_ROLE, this._button, 0, options.position);

        Main.wm.addKeybinding(
            TOGGLE_KEYBINDING,
            this._settings,
            Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._button?.menu.toggle());
        this._keybindingAdded = true;
    }

    _removeButton() {
        if (this._keybindingAdded) {
            Main.wm.removeKeybinding(TOGGLE_KEYBINDING);
            this._keybindingAdded = false;
        }
        // Al destruirse, el panel lo quita de statusArea.
        this._button?.destroy();
        this._button = null;
    }
}
