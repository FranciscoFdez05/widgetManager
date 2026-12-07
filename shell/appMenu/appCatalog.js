/**
 * Adapter entre las APIs de aplicaciones de GNOME Shell (Shell.AppSystem,
 * favoritos y uso) y los registros planos de core/appMenuModel.js.
 *
 * Cachea la lista de aplicaciones instaladas y la invalida cuando la shell
 * avisa de que ha cambiado, para no releer los .desktop en cada apertura.
 */

import Shell from 'gi://Shell';

import * as AppFavorites from 'resource:///org/gnome/shell/ui/appFavorites.js';

import {parseCategories} from '../../core/appMenuModel.js';

/**
 * Accesos rapidos: el primer id instalado de cada lista. Hay varias
 * alternativas porque el terminal por defecto cambia entre versiones.
 */
export const QUICK_LINKS = Object.freeze([
    {label: 'Archivos', icon: 'folder-symbolic', ids: ['org.gnome.Nautilus.desktop']},
    {label: 'Ajustes', icon: 'preferences-system-symbolic', ids: ['org.gnome.Settings.desktop', 'gnome-control-center.desktop']},
    {label: 'Terminal', icon: 'utilities-terminal-symbolic',
        ids: ['org.gnome.Ptyxis.desktop', 'org.gnome.Terminal.desktop', 'org.gnome.Console.desktop']},
]);

/**
 * @typedef {import('../../core/appMenuModel.js').AppRecord & {app: Shell.App}} ShellAppRecord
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
                return app ? {label, icon, record: toRecord(app)} : null;
            })
            .filter(Boolean);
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
