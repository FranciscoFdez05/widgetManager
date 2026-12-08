/**
 * Punto de entrada de Widget Manager para GNOME Shell 45-50.
 *
 * Solo orquesta el ciclo de vida: crea las piezas en enable() y las
 * destruye en disable(), como exige la revision de extensions.gnome.org.
 */

import Meta from 'gi://Meta';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

import {LayoutStore} from './core/layoutStore.js';
import {DesktopController} from './shell/desktopController.js';
import {DockController} from './shell/dockController.js';
import {DockInfoController} from './shell/dockInfoController.js';
import {Geocoder} from './shell/geocoder.js';
import {HttpClient} from './shell/httpClient.js';
import {Launcher} from './shell/launcher.js';
import {SystemEvents} from './shell/systemEvents.js';
import {TopBarController} from './shell/topBarController.js';
import {AppMenuController} from './shell/appMenu/appMenuController.js';
import {createWidget} from './widgets/index.js';

const TOGGLE_EDIT_KEYBINDING = 'toggle-edit-mode';

export default class WidgetManagerExtension extends Extension {
    enable() {
        this._settings = this.getSettings();

        // Servicios compartidos por todos los widgets (una sola sesion HTTP
        // y una sola cache) que se inyectan en lugar de crearse en cada uno.
        const http = new HttpClient();
        const systemEvents = new SystemEvents();
        systemEvents.enable();
        this._services = {http, geocoder: new Geocoder(http), launcher: new Launcher(), systemEvents};

        this._desktop = new DesktopController({
            settings: this._settings,
            store: new LayoutStore(this._settings),
            createWidget,
            services: this._services,
        });
        this._desktop.enable();

        this._topBar = new TopBarController(this._settings);
        this._topBar.enable();

        this._appMenu = new AppMenuController(this._settings);
        this._appMenu.enable();

        this._dock = new DockController(this._settings);
        this._dock.enable();

        this._dockInfo = new DockInfoController({
            settings: this._settings,
            services: this._services,
            openPreferences: () => this.openPreferences(),
        });
        this._dockInfo.enable();

        Main.wm.addKeybinding(
            TOGGLE_EDIT_KEYBINDING,
            this._settings,
            Meta.KeyBindingFlags.NONE,
            Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
            () => this._settings.set_boolean('edit-mode', !this._settings.get_boolean('edit-mode')));
    }

    disable() {
        Main.wm.removeKeybinding(TOGGLE_EDIT_KEYBINDING);

        this._topBar?.disable();
        this._topBar = null;

        this._appMenu?.disable();
        this._appMenu = null;

        this._dock?.disable();
        this._dock = null;

        this._dockInfo?.disable();
        this._dockInfo = null;

        this._desktop?.destroy();
        this._desktop = null;

        this._services?.http.destroy();
        this._services?.systemEvents.destroy();
        this._services = null;

        this._settings = null;
    }
}
