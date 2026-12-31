/**
 * Ventana de preferencias de Widget Manager (libadwaita).
 */

import GLib from 'gi://GLib';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {setLanguage} from './core/i18n.js';
import {buildAppMenuPage} from './prefs/appMenuPage.js';
import {buildAppearancePage} from './prefs/appearancePage.js';
import {buildBackupGroup} from './prefs/backupGroup.js';
import {DependenciesGroup} from './prefs/dependenciesGroup.js';
import {buildDockPage} from './prefs/dockPage.js';
import {buildGeneralPage} from './prefs/generalPage.js';
import {buildTopBarPage} from './prefs/topBarPage.js';
import {UpdateGroup} from './prefs/updateGroup.js';
import {WidgetsPageController} from './prefs/widgetsPage.js';

const DEFAULT_WINDOW_SIZE = [720, 780];

export default class WidgetManagerPreferences extends ExtensionPreferences {
    /**
     * @param {Adw.PreferencesWindow} window
     */
    fillPreferencesWindow(window) {
        setLanguage(GLib.get_language_names());
        const settings = this.getSettings();
        // Se guarda en la ventana para que GSettings viva tanto como ella y
        // sigan funcionando los enlaces de las filas.
        window._widgetManagerSettings = settings;

        window.add(new WidgetsPageController(settings, window).page);
        const generalPage = buildGeneralPage(settings);
        generalPage.add(buildBackupGroup(settings, window));
        generalPage.add(new DependenciesGroup({window}).group);
        generalPage.add(new UpdateGroup({
            window,
            extensionPath: this.path,
            installedVersion: this.metadata['version-name'] ?? '',
        }).group);
        window.add(generalPage);
        window.add(buildAppearancePage(settings));
        window.add(buildTopBarPage(settings));
        window.add(buildAppMenuPage(settings));
        window.add(buildDockPage(settings));
        window.set_default_size(...DEFAULT_WINDOW_SIZE);
    }
}
