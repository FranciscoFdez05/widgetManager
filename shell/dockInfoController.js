/**
 * Islas de informacion junto al Ubuntu Dock.
 *
 * Cuando el dock esta abajo en modo bloque, reserva toda la franja inferior
 * de la pantalla pero su bloque solo ocupa el centro: a los lados queda un
 * hueco vacio. Este controlador coloca ahi dos islas con los indicadores
 * que elija el usuario (tiempo, CPU, RAM...).
 *
 * El dock no se modifica: se lee la posicion de su bloque (`#dash`) y el
 * area de trabajo, y las islas se recolocan cuando cambian.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {_} from '../core/i18n.js';
import {
    DOCK_INFO_INDICATORS, DOCK_INFO_SIDES, HIDDEN_SIDE, buildDockInfoStyle, computeDockInfoZones,
    indicatorSide, readDockInfoOptions, setIndicatorSide,
} from '../core/dockInfoModel.js';
import {makeBox} from './compat.js';
import {createIndicator} from './dockInfoIndicators.js';

const DOCK_CONTAINER_NAME = 'dashtodockContainer';
const DASH_NAME = 'dash';
/** Profundidad maxima al buscar `#dash` dentro del contenedor del dock. */
const DASH_SEARCH_DEPTH = 6;
const SETTINGS_PREFIX = 'dock-info-';

export class DockInfoController {
    /**
     * @param {object} params
     * @param {import('gi://Gio').default.Settings} params.settings
     * @param {{http: object, geocoder: object, systemEvents: import('./systemEvents.js').SystemEvents}} params.services
     *   Servicios compartidos de la extension.
     * @param {() => void} params.openPreferences
     */
    constructor({settings, services, openPreferences}) {
        this._settings = settings;
        this._services = services;
        this._openPreferences = openPreferences;
        this._islands = new Map();
        this._signals = [];
        this._dash = null;
        this._dashSignalIds = [];
        this._rebuildId = 0;
        this._relayoutId = 0;
        this._unsubscribeEvents = null;
    }

    enable() {
        for (const side of DOCK_INFO_SIDES)
            this._islands.set(side, new DockInfoIsland(side, this));
        this._connect(this._settings, 'changed', (_settings, key) => {
            if (key.startsWith(SETTINGS_PREFIX))
                this._scheduleRebuild();
        });
        this._connect(Main.layoutManager, 'monitors-changed', () => this._scheduleRelayout());
        this._connect(global.display, 'workareas-changed', () => this._scheduleRelayout());
        // Tras suspender, los temporizadores de GLib no han avanzado; al
        // volver la red, el tiempo puede cargarse ya sin esperar su ciclo.
        const refreshAll = () => this._islands.forEach(island => island.refresh());
        this._unsubscribeEvents = this._services.systemEvents.subscribe({
            onResume: refreshAll,
            onNetworkRestored: refreshAll,
        });
        this._rebuild();
    }

    disable() {
        for (const [object, id] of this._signals)
            object.disconnect(id);
        this._signals = [];
        this._unsubscribeEvents?.();
        this._unsubscribeEvents = null;
        this._watchDash(null);
        for (const sourceId of [this._rebuildId, this._relayoutId]) {
            if (sourceId)
                GLib.source_remove(sourceId);
        }
        this._rebuildId = 0;
        this._relayoutId = 0;
        for (const island of this._islands.values())
            island.destroy();
        this._islands.clear();
    }

    /** @returns {import('../core/dockInfoModel.js').DockInfoOptions} */
    get options() {
        return readDockInfoOptions(this._settings);
    }

    /**
     * @param {string} id
     * @param {'left' | 'right' | 'hidden'} side
     */
    setIndicatorSide(id, side) {
        const next = setIndicatorSide(this.options, id, side);
        this._settings.set_strv('dock-info-left', next.left);
        this._settings.set_strv('dock-info-right', next.right);
    }

    /**
     * @param {string} city - Vacio = ubicacion del sistema.
     */
    setCity(city) {
        this._settings.set_string('dock-info-weather-city', city.trim());
    }

    openPreferences() {
        this._openPreferences();
    }

    /**
     * @param {GObject.Object} object
     * @param {string} signal
     * @param {Function} handler
     */
    _connect(object, signal, handler) {
        this._signals.push([object, object.connect(signal, handler)]);
    }

    // Cambiar un indicador de lado escribe dos claves seguidas: se agrupan
    // en un idle para reconstruir una sola vez.
    _scheduleRebuild() {
        if (this._rebuildId)
            return;
        this._rebuildId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._rebuildId = 0;
            this._rebuild();
            return GLib.SOURCE_REMOVE;
        });
    }

    _rebuild() {
        const options = this.options;
        const services = {http: this._services.http, geocoder: this._services.geocoder, city: options.city};
        for (const [side, island] of this._islands)
            island.setIndicators(options[side], services, buildDockInfoStyle(options));
        this._relayout();
    }

    _scheduleRelayout() {
        if (this._relayoutId)
            return;
        this._relayoutId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._relayoutId = 0;
            this._relayout();
            return GLib.SOURCE_REMOVE;
        });
    }

    _relayout() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (!monitor) {
            this._islands.forEach(island => island.place(null));
            return;
        }
        const dash = findDockDash(monitor);
        this._watchDash(dash);
        const zones = computeDockInfoZones({
            monitor,
            workArea: Main.layoutManager.getWorkAreaForMonitor(monitor.index),
            dash: dash ? screenRect(dash) : null,
        });
        for (const [side, island] of this._islands)
            island.place(zones?.[side] ?? null);
    }

    /**
     * El bloque cambia de ancho al abrir o cerrar aplicaciones sin que
     * cambie el area de trabajo, y el dock lo recrea al cambiar sus ajustes.
     *
     * @param {Clutter.Actor | null} dash
     */
    _watchDash(dash) {
        if (dash === this._dash)
            return;
        for (const id of this._dashSignalIds)
            this._dash.disconnect(id);
        this._dashSignalIds = [];
        this._dash = dash;
        if (!dash)
            return;
        this._dashSignalIds = [
            dash.connect('notify::allocation', () => this._scheduleRelayout()),
            dash.connect('destroy', () => {
                // Ya destruido: no se puede desconectar, solo olvidar.
                this._dashSignalIds = [];
                this._dash = null;
                this._scheduleRelayout();
            }),
        ];
    }
}

/** Una isla: fondo propio, indicadores con su temporizador y menu contextual. */
class DockInfoIsland {
    /**
     * @param {'left' | 'right'} side
     * @param {DockInfoController} controller
     */
    constructor(side, controller) {
        this._side = side;
        this._controller = controller;
        this._indicators = [];
        this._sourceIds = [];
        this._menu = null;
        this._menuManager = null;

        this.actor = new St.Widget({
            style_class: 'wm-dock-info',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            clip_to_allocation: true,
            visible: false,
        });
        this._content = makeBox(false, {
            style_class: 'wm-dock-info-content',
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: true,
            y_expand: true,
        });
        this.actor.add_child(this._content);
        this.actor.connect('button-press-event', (_actor, event) => this._onButtonPress(event));
        // La isla se oculta con pantalla completa (trackFullscreen) o sin
        // hueco junto al dock; mientras tanto no se leen datos y al volver a
        // verse se ponen al dia.
        this.actor.connect('notify::visible', () => {
            if (this.actor.visible)
                this.refresh();
        });
        Main.layoutManager.addChrome(this.actor, {affectsStruts: false, trackFullscreen: true});
    }

    /**
     * @param {Array<string>} ids
     * @param {import('./dockInfoIndicators.js').IndicatorServices} services
     * @param {string} style - CSS en linea del fondo.
     */
    setIndicators(ids, services, style) {
        this._clearIndicators();
        this.actor.set_style(style);
        for (const id of ids) {
            const indicator = createIndicator(id, services);
            this._content.add_child(indicator.actor);
            // Oculta, la primera lectura la hace refresh() al mostrarse.
            if (this.actor.visible)
                indicator.update();
            this._sourceIds.push(GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, indicator.intervalSeconds, () => {
                if (this.actor.visible)
                    indicator.update();
                return GLib.SOURCE_CONTINUE;
            }));
            this._indicators.push(indicator);
        }
    }

    /** Lee ya todos los indicadores, fuera de su ciclo. */
    refresh() {
        for (const indicator of this._indicators) {
            try {
                indicator.update();
            } catch (error) {
                console.error(`[widget-manager] Indicador del dock: ${error.message}`);
            }
        }
    }

    /**
     * @param {import('../core/dockInfoModel.js').Rect | null} zone - Null la oculta.
     */
    place(zone) {
        if (!zone || this._indicators.length === 0) {
            this.actor.hide();
            return;
        }
        this.actor.set_position(zone.x, zone.y);
        this.actor.set_size(zone.width, zone.height);
        this.actor.show();
    }

    destroy() {
        this._clearIndicators();
        // El menu vive en Main.uiGroup, fuera de la isla.
        this._menu?.destroy();
        this._menu = null;
        this._menuManager = null;
        Main.layoutManager.removeChrome(this.actor);
        this.actor.destroy();
    }

    _clearIndicators() {
        this._sourceIds.forEach(sourceId => GLib.source_remove(sourceId));
        this._sourceIds = [];
        this._indicators.forEach(indicator => indicator.destroy());
        this._indicators = [];
    }

    /**
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    _onButtonPress(event) {
        if (event.get_button() !== Clutter.BUTTON_SECONDARY)
            return Clutter.EVENT_PROPAGATE;
        // Se rehace en cada apertura para que refleje los ajustes actuales.
        this._menu?.destroy();
        this._buildMenu();
        this._menu.open();
        return Clutter.EVENT_STOP;
    }

    _buildMenu() {
        this._menu = new PopupMenu.PopupMenu(this.actor, 0.5, St.Side.BOTTOM);
        Main.uiGroup.add_child(this._menu.actor);
        this._menu.actor.hide();
        this._menuManager = new PopupMenu.PopupMenuManager(this.actor);
        this._menuManager.addMenu(this._menu);

        const options = this._controller.options;
        this._menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Indicadores de este lado')));
        for (const {id, title} of DOCK_INFO_INDICATORS) {
            const item = new PopupMenu.PopupSwitchMenuItem(_(title), indicatorSide(options, id) === this._side);
            item.connect('toggled', (_item, state) =>
                this._controller.setIndicatorSide(id, state ? this._side : HIDDEN_SIDE));
            this._menu.addMenuItem(item);
        }

        this._menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem(_('Ubicacion del tiempo')));
        this._menu.addMenuItem(this._buildCityItem(options.city));
        if (options.city)
            this._menu.addAction(_('Usar la ubicacion del sistema'), () => this._controller.setCity(''));

        this._menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._menu.addAction(_('Preferencias'), () => this._controller.openPreferences());
    }

    /**
     * Campo de texto para la ciudad; se guarda al pulsar Intro.
     *
     * @param {string} city
     * @returns {PopupMenu.PopupBaseMenuItem}
     */
    _buildCityItem(city) {
        const item = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const entry = new St.Entry({
            text: city,
            hint_text: _('Ubicacion del sistema'),
            can_focus: true,
            x_expand: true,
            style_class: 'wm-dock-info-entry',
        });
        entry.clutter_text.connect('activate', () => {
            this._controller.setCity(entry.get_text());
            this._menu.close();
        });
        item.add_child(entry);
        return item;
    }
}

/**
 * @param {{x: number, y: number, width: number, height: number}} monitor
 * @returns {Clutter.Actor | null} Bloque del dock en ese monitor.
 */
function findDockDash(monitor) {
    for (const container of findByName(Main.layoutManager.uiGroup, DOCK_CONTAINER_NAME, 2)) {
        const dash = findByName(container, DASH_NAME, DASH_SEARCH_DEPTH)[0];
        if (!dash || !dash.mapped)
            continue;
        const rect = screenRect(dash);
        const centerX = rect.x + rect.width / 2;
        if (centerX >= monitor.x && centerX < monitor.x + monitor.width)
            return dash;
    }
    return null;
}

/**
 * @param {Clutter.Actor} root
 * @param {string} name
 * @param {number} depth - Niveles por debajo de `root` que se recorren.
 * @returns {Array<Clutter.Actor>}
 */
function findByName(root, name, depth) {
    const found = [];
    for (const child of root.get_children()) {
        if (child.get_name() === name)
            found.push(child);
        else if (depth > 1)
            found.push(...findByName(child, name, depth - 1));
    }
    return found;
}

/**
 * @param {Clutter.Actor} actor
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function screenRect(actor) {
    const [x, y] = actor.get_transformed_position();
    const [width, height] = actor.get_transformed_size();
    return {x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height)};
}
