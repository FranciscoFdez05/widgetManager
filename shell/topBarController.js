/**
 * Ajustes de la barra superior: estilo pegado o en bloque, color y
 * transparencia del fondo (fija o dinamica segun las ventanas), visibilidad
 * de Actividades, reloj y ajustes rapidos, y posicion del reloj.
 *
 * Cada aplicacion parte de restaurar el estado original, de modo que el
 * resultado depende solo de los ajustes actuales y desactivar la extension
 * deja la barra exactamente como estaba.
 */

import GLib from 'gi://GLib';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {
    buildIslandStyle, buildPanelBoxStyle, buildPanelStyle, readIslandOptions, readPanelOptions,
} from '../core/shellStyles.js';
import {WindowOverlapWatcher} from './windowOverlapWatcher.js';

/** Elementos de Main.panel.statusArea que se pueden ocultar, por clave de ajustes. */
const TOGGLEABLE_ITEMS = Object.freeze({
    'topbar-show-activities': 'activities',
    'topbar-show-clock': 'dateMenu',
    'topbar-show-quick-settings': 'quickSettings',
    'topbar-show-keyboard': 'keyboard',
    'topbar-show-a11y': 'a11y',
});

/**
 * Elementos con isla y su nombre en Main.panel.statusArea. El menu de
 * aplicaciones no esta: su boton se recrea a menudo y AppMenuController
 * le aplica la isla al crearlo.
 */
const ISLAND_STATUS_AREA = Object.freeze({
    activities: 'activities',
    clock: 'dateMenu',
    keyboard: 'keyboard',
    a11y: 'a11y',
    quickSettings: 'quickSettings',
});

export class TopBarController {
    /**
     * @param {object} settings - Gio.Settings de la extension.
     */
    constructor(settings) {
        this._settings = settings;
        this._hiddenActors = new Set();
        /** @type {Map<St.Widget, string | null>} Estilo original de cada boton con isla. */
        this._islandOriginals = new Map();
        this._clockOrigin = null;
        this._styleOverridden = false;
        this._originalStyle = null;
        this._originalBoxStyle = null;
        this._panelOptions = null;
        this._overlapWatcher = null;
        this._handlerId = 0;
        this._styleHandlerId = 0;
        this._reassertIdleId = 0;
        this._appliedStyle = null;
    }

    enable() {
        this._originalStyle = Main.panel.get_style();
        this._originalBoxStyle = Main.layoutManager.panelBox.get_style();
        this._handlerId = this._settings.connect('changed', (_settings, key) => {
            if (key.startsWith('topbar-'))
                this._apply();
        });
        // Otras extensiones (o la propia shell al salir del bloqueo) pueden
        // reescribir el estilo en linea de la barra despues de aplicarlo
        // nosotros; si pasa, se vuelve a imponer el nuestro.
        this._styleHandlerId = Main.panel.connect('notify::style', () => this._scheduleReassert());
        this._apply();
    }

    disable() {
        if (this._handlerId) {
            this._settings.disconnect(this._handlerId);
            this._handlerId = 0;
        }
        if (this._styleHandlerId) {
            Main.panel.disconnect(this._styleHandlerId);
            this._styleHandlerId = 0;
        }
        if (this._reassertIdleId) {
            GLib.source_remove(this._reassertIdleId);
            this._reassertIdleId = 0;
        }
        this._restore();
    }

    /**
     * Reaplica el fondo en un idle si alguien ha cambiado el estilo de la
     * barra. El idle evita un bucle de senales si otra extension hace lo
     * mismo: como mucho hay una reaplicacion por vuelta del bucle principal.
     */
    _scheduleReassert() {
        if (!this._styleOverridden || this._reassertIdleId || Main.panel.get_style() === this._appliedStyle)
            return;
        this._reassertIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._reassertIdleId = 0;
            if (this._styleOverridden && Main.panel.get_style() !== this._appliedStyle)
                this._applyBackground();
            return GLib.SOURCE_REMOVE;
        });
    }

    _apply() {
        this._restore();
        if (!this._settings.get_boolean('topbar-enabled'))
            return;
        this._panelOptions = readPanelOptions(this._settings);
        if (this._panelOptions.dynamicOpacity) {
            this._overlapWatcher = new WindowOverlapWatcher(() => this._applyBackground());
            this._overlapWatcher.enable();
        }
        this._applyBackground();
        this._applyVisibility();
        this._applyClockPosition();
        this._applyIslands();
    }

    _applyIslands() {
        const options = readIslandOptions(this._settings);
        const style = buildIslandStyle(options);
        for (const item of options.items) {
            const button = Main.panel.statusArea[ISLAND_STATUS_AREA[item]];
            if (!button)
                continue;
            this._islandOriginals.set(button, button.get_style());
            button.set_style(style);
        }
    }

    _applyBackground() {
        const touching = this._overlapWatcher?.touching ?? false;
        this._appliedStyle = buildPanelStyle(this._panelOptions, touching);
        this._styleOverridden = true;
        Main.panel.set_style(this._appliedStyle);
        Main.layoutManager.panelBox.set_style(buildPanelBoxStyle(this._panelOptions) || this._originalBoxStyle);
    }

    _applyVisibility() {
        for (const [key, itemName] of Object.entries(TOGGLEABLE_ITEMS)) {
            if (this._settings.get_boolean(key))
                continue;
            const container = Main.panel.statusArea[itemName]?.container;
            if (container?.visible) {
                container.hide();
                this._hiddenActors.add(container);
            }
        }
    }

    _applyClockPosition() {
        const container = Main.panel.statusArea.dateMenu?.container;
        const target = this._clockBox(this._settings.get_string('topbar-clock-position'));
        const parent = container?.get_parent();
        if (!container || !target || !parent || parent === target)
            return;

        this._clockOrigin = {parent, index: parent.get_children().indexOf(container)};
        parent.remove_child(container);
        // A la derecha va antes de los indicadores; a la izquierda, al final.
        const index = target === Main.panel._rightBox ? 0 : target.get_n_children();
        target.insert_child_at_index(container, index);
    }

    /**
     * Cajas internas del panel (API privada, estable desde GNOME 3.x).
     *
     * @param {string} position
     * @returns {St.BoxLayout | undefined}
     */
    _clockBox(position) {
        return {
            left: Main.panel._leftBox,
            center: Main.panel._centerBox,
            right: Main.panel._rightBox,
        }[position];
    }

    _restore() {
        this._overlapWatcher?.disable();
        this._overlapWatcher = null;

        if (this._styleOverridden) {
            // Se marca antes de restaurar para que notify::style no lo reimponga.
            this._styleOverridden = false;
            this._appliedStyle = null;
            Main.panel.set_style(this._originalStyle);
            Main.layoutManager.panelBox.set_style(this._originalBoxStyle);
        }

        for (const [button, style] of this._islandOriginals)
            button.set_style(style);
        this._islandOriginals.clear();

        for (const actor of this._hiddenActors)
            actor.show();
        this._hiddenActors.clear();

        if (this._clockOrigin) {
            const container = Main.panel.statusArea.dateMenu?.container;
            const {parent, index} = this._clockOrigin;
            container?.get_parent()?.remove_child(container);
            if (container)
                parent.insert_child_at_index(container, index);
            this._clockOrigin = null;
        }
    }
}
