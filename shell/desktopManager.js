/**
 * Reparte los widgets entre los monitores: crea un DesktopController por
 * cada uno, con su rejilla y su vista de la disposicion.
 */

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {clampRect, findFreeSlot} from '../core/gridEngine.js';
import {_} from '../core/i18n.js';
import {updateWidget} from '../core/layoutModel.js';
import {MonitorStore} from '../core/monitorStore.js';
import {DesktopController} from './desktopController.js';

export class DesktopManager {
    /**
     * @param {object} params
     * @param {Gio.Settings} params.settings
     * @param {import('../core/layoutStore.js').LayoutStore} params.store
     * @param {import('../core/layoutHistory.js').LayoutHistory} params.history
     * @param {import('./interfaceTheme.js').InterfaceTheme} params.interfaceTheme
     * @param {Function} params.createWidget
     * @param {import('../widgets/baseWidget.js').WidgetServices} params.services
     */
    constructor(params) {
        this._params = params;
        this._settings = params.settings;
        this._store = params.store;
        /** @type {Array<DesktopController>} Uno por monitor, en el mismo orden. */
        this._controllers = [];
        this._mainIndex = 0;
        this._rebuildId = 0;
        this._monitorsId = 0;
        this._settingId = 0;
    }

    enable() {
        this._monitorsId = Main.layoutManager.connect('monitors-changed', () => this._scheduleRebuild());
        this._settingId = this._settings.connect('changed::monitor-index', () => this._scheduleRebuild());
        this._rebuild();
    }

    destroy() {
        if (this._rebuildId)
            GLib.source_remove(this._rebuildId);
        this._rebuildId = 0;
        if (this._monitorsId)
            Main.layoutManager.disconnect(this._monitorsId);
        if (this._settingId)
            this._settings.disconnect(this._settingId);
        this._monitorsId = 0;
        this._settingId = 0;
        this._destroyControllers();
    }

    /** Redibuja los widgets de todos los monitores. */
    redraw() {
        this._controllers.forEach(controller => controller.redraw());
    }

    _destroyControllers() {
        this._controllers.forEach(controller => controller.destroy());
        this._controllers = [];
    }

    _scheduleRebuild() {
        if (this._rebuildId)
            return;
        this._rebuildId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._rebuildId = 0;
            this._rebuild();
            return GLib.SOURCE_REMOVE;
        });
    }

    /** @returns {number} */
    _resolveMainIndex() {
        const index = this._settings.get_int('monitor-index');
        return Main.layoutManager.monitors[index] ? index : Math.max(0, Main.layoutManager.primaryIndex);
    }

    /**
     * Rehace los controladores solo si cambia el numero de monitores o cual
     * es el principal; de los cambios de tamano se ocupa cada uno.
     */
    _rebuild() {
        const count = Main.layoutManager.monitors.length;
        const mainIndex = this._resolveMainIndex();
        if (count === this._controllers.length && mainIndex === this._mainIndex)
            return;

        this._destroyControllers();
        this._mainIndex = mainIndex;
        if (this._settings.get_int('active-monitor-index') !== mainIndex)
            this._settings.set_int('active-monitor-index', mainIndex);
        for (let index = 0; index < count; index++) {
            const controller = new DesktopController({
                ...this._params,
                store: new MonitorStore(this._store, index, () => this._mainIndex),
                monitorIndex: index,
                isMain: index === mainIndex,
                getMonitorTargets: () => this._monitorTargets(index),
                moveToMonitor: (id, target) => this._moveToMonitor(id, target),
            });
            this._controllers.push(controller);
            try {
                controller.enable();
            } catch (error) {
                // Un monitor con problemas no debe dejar sin widgets a los demas.
                console.error(`[widget-manager] Monitor ${index}: ${error.message}`);
            }
        }
    }

    /**
     * @param {number} current
     * @returns {Array<[number, string]>} Los demas monitores, con su nombre visible.
     */
    _monitorTargets(current) {
        return this._controllers.map((_controller, index) => [index, index === this._mainIndex
            ? _`Monitor ${index + 1} (principal)` : _`Monitor ${index + 1}`])
            .filter(([index]) => index !== current);
    }

    /**
     * @param {string} id
     * @param {number} target
     */
    _moveToMonitor(id, target) {
        const grid = this._controllers[target]?.gridSize;
        const entry = this._store.load().widgets.find(widget => widget.id === id);
        if (!grid || !entry)
            return;
        const size = clampRect(entry, grid.cols, grid.rows);
        const slot = findFreeSlot(size, this._controllers[target].loadLayout().widgets, grid.cols, grid.rows, size);
        if (!slot) {
            Main.notify('Widget Manager', _('No queda sitio libre en ese monitor'));
            return;
        }
        // Los del principal no llevan monitor: asi lo siguen si cambia. La
        // posicion libre era de la otra pantalla y ya no sirve.
        this._store.update(layout => updateWidget(layout, id, {
            ...slot, w: size.w, h: size.h, free: null, monitor: target === this._mainIndex ? undefined : target,
        }));
    }
}
