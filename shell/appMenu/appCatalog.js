/**
 * Adapter entre las APIs de aplicaciones de GNOME Shell (Shell.AppSystem,
 * favoritos y uso) y los registros planos de core/appMenuModel.js.
 *
 * Cachea la lista de aplicaciones instaladas y la invalida cuando la shell
 * avisa de que ha cambiado, para no releer los .desktop en cada apertura.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

import {_, N_} from '../../core/i18n.js';
import {groupByFolders, parseCategories} from '../../core/appMenuModel.js';

const APP_FOLDERS_SCHEMA = 'org.gnome.desktop.app-folders';
const APP_FOLDER_SCHEMA = 'org.gnome.desktop.app-folders.folder';
const APP_FOLDERS_PATH = '/org/gnome/desktop/app-folders/folders/';

/**
 * Accesos rapidos: el primer id instalado de cada lista. Hay varias
 * alternativas porque el terminal por defecto cambia entre versiones.
 */
export const QUICK_LINKS = Object.freeze([
    {label: N_('Archivos'), icon: 'folder-symbolic', ids: ['org.gnome.Nautilus.desktop']},
    {label: N_('Ajustes'), icon: 'preferences-system-symbolic', ids: ['org.gnome.Settings.desktop', 'gnome-control-center.desktop']},
    {label: N_('Terminal'), icon: 'utilities-terminal-symbolic',
        ids: ['org.gnome.Ptyxis.desktop', 'org.gnome.Terminal.desktop', 'org.gnome.Console.desktop']},
]);

/**
 * Carpetas del usuario. `dir` es la clave de GLib.UserDirectory; la
 * carpeta personal no tiene. Las que no existan en el sistema se omiten.
 */
export const PLACES = Object.freeze([
    {label: N_('Carpeta personal'), icon: 'user-home-symbolic', dir: null},
    {label: N_('Documentos'), icon: 'folder-documents-symbolic', dir: 'DIRECTORY_DOCUMENTS'},
    {label: N_('Descargas'), icon: 'folder-download-symbolic', dir: 'DIRECTORY_DOWNLOAD'},
    {label: N_('Imagenes'), icon: 'folder-pictures-symbolic', dir: 'DIRECTORY_PICTURES'},
    {label: N_('Musica'), icon: 'folder-music-symbolic', dir: 'DIRECTORY_MUSIC'},
    {label: N_('Videos'), icon: 'folder-videos-symbolic', dir: 'DIRECTORY_VIDEOS'},
]);

/**
 * @typedef {import('../../core/appMenuModel.js').AppRecord & {app: Shell.App}} ShellAppRecord
 *
 * @typedef {object} PlaceRecord
 * @property {string} label
 * @property {string} icon
 * @property {string} uri
 */

export class AppCatalog {
    constructor() {
        this._appSystem = Shell.AppSystem.get_default();
        /** @type {Array<ShellAppRecord> | null} */
        this._installed = null;
        this._installedHandlerId = this._appSystem.connect('installed-changed', () => {
            this._installed = null;
        });
    }

    destroy() {
        if (this._installedHandlerId) {
            this._appSystem.disconnect(this._installedHandlerId);
            this._installedHandlerId = 0;
        }
        this._installed = null;
    }

    /**
     * @returns {Array<ShellAppRecord>} Aplicaciones visibles en menus.
     */
    installed() {
        if (!this._installed) {
            this._installed = this._appSystem.get_installed()
                .filter(info => info.should_show())
                .map(info => this._appSystem.lookup_app(info.get_id()))
                .filter(Boolean)
                .map(toRecord);
        }
        return this._installed;
    }

    /**
     * @returns {Array<ShellAppRecord>} Favoritos del dock, en su orden.
     */
    favorites() {
        return AppFavorites.getAppFavorites().getFavorites().map(toRecord);
    }

    /**
     * @param {number} limit
     * @returns {Array<ShellAppRecord>} Mas usadas segun la propia shell.
     */
    mostUsed(limit) {
        return Shell.AppUsage.get_default().get_most_used()
            .filter(app => app.get_app_info()?.should_show() ?? false)
            .slice(0, limit)
            .map(toRecord);
    }

    /**
     * @returns {Array<{label: string, icon: string, record: ShellAppRecord}>}
     *     Accesos rapidos instalados.
     */
    quickLinks() {
        return QUICK_LINKS
            .map(({label, icon, ids}) => {
                const app = ids.map(id => this._appSystem.lookup_app(id)).find(Boolean);
                return app ? {label: _(label), icon, record: toRecord(app)} : null;
            })
            .filter(Boolean);
    }

    /**
     * @returns {Array<PlaceRecord>} Carpetas del usuario que existen, sin repetir.
     */
    places() {
        const home = GLib.get_home_dir();
        const seen = new Set();
        const places = [];
        for (const {label, icon, dir} of PLACES) {
            // Sin xdg-user-dirs, las carpetas especiales apuntan a la personal.
            const path = dir ? GLib.get_user_special_dir(GLib.UserDirectory[dir]) : home;
            if (!path || seen.has(path) || (dir && path === home) || !GLib.file_test(path, GLib.FileTest.IS_DIR))
                continue;
            seen.add(path);
            places.push({label: _(label), icon, uri: Gio.File.new_for_path(path).get_uri()});
        }
        return places;
    }

    /**
     * Carpetas de la cuadricula de aplicaciones de GNOME con sus
     * aplicaciones, y las que no estan en ninguna.
     *
     * @returns {{folders: Array<{id: string, name: string, apps: Array<ShellAppRecord>}>,
     *     loose: Array<ShellAppRecord>}}
     */
    appFolders() {
        return groupByFolders(this.installed(), readFolderDefinitions());
    }

    /**
     * Abre una carpeta con el gestor de archivos predeterminado.
     *
     * @param {PlaceRecord} place
     */
    openPlace(place) {
        try {
            Gio.AppInfo.launch_default_for_uri(place.uri, global.create_app_launch_context(0, -1));
        } catch (error) {
            console.warn(`[widget-manager] No se pudo abrir ${place.uri}: ${error.message}`);
        }
    }

    /**
     * Abre la aplicacion o enfoca su ventana si ya esta abierta.
     *
     * @param {ShellAppRecord} record
     */
    launch(record) {
        record.app.activate();
    }
}

/**
 * @param {Shell.App} app
 * @returns {ShellAppRecord}
 */
function toRecord(app) {
    const info = app.get_app_info();
    return {
        id: app.get_id(),
        name: app.get_name() ?? app.get_id(),
        categories: parseCategories(info?.get_categories?.()),
        keywords: info?.get_keywords?.() ?? [],
        description: app.get_description() ?? '',
        app,
    };
}

/**
 * Lee las carpetas de la cuadricula de aplicaciones desde GSettings.
 *
 * @returns {Array<import('../../core/appMenuModel.js').AppFolderDefinition>}
 *     Vacio si el esquema no esta instalado.
 */
function readFolderDefinitions() {
    const source = Gio.SettingsSchemaSource.get_default();
    if (!source?.lookup(APP_FOLDERS_SCHEMA, true) || !source.lookup(APP_FOLDER_SCHEMA, true))
        return [];
    const folders = new Gio.Settings({schema_id: APP_FOLDERS_SCHEMA});
    return folders.get_strv('folder-children').map(id => {
        const folder = new Gio.Settings({schema_id: APP_FOLDER_SCHEMA, path: `${APP_FOLDERS_PATH}${id}/`});
        return {
            id,
            name: folderName(folder.get_string('name'), folder.get_boolean('translate')),
            apps: folder.get_strv('apps'),
            categories: folder.get_strv('categories'),
            excludedApps: folder.get_strv('excluded-apps'),
        };
    });
}

/**
 * Las carpetas por defecto guardan el nombre de un fichero .directory que
 * hay que traducir; las del usuario guardan el nombre tal cual.
 *
 * @param {string} name
 * @param {boolean} translate
 * @returns {string}
 */
function folderName(name, translate) {
    if (translate && typeof Shell.util_get_translated_folder_name === 'function')
        return Shell.util_get_translated_folder_name(name) ?? name.replace(/\.directory$/, '');
    return name.replace(/\.directory$/, '');
}
