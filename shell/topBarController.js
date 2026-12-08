/**
 * Ajustes de la barra superior: estilo pegado o en bloque, color y
 * transparencia del fondo (fija o dinamica segun las ventanas), visibilidad
 * de Actividades, reloj y ajustes rapidos, y posicion del reloj.
 *
 * Cada aplicacion parte de restaurar el estado original, de modo que el
 * resultado depende solo de los ajustes actuales y desactivar la extension
 * deja la barra exactamente como estaba.
 */

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {buildPanelBoxStyle, buildPanelStyle, readPanelOptions} from '../core/shellStyles.js';
import {WindowOverlapWatcher} from './windowOverlapWatcher.js';

/** Elementos de Main.panel.statusArea que se pueden ocultar, por clave de ajustes. */
const TOGGLEABLE_ITEMS = Object.freeze({
    'topbar-show-activities': 'activities',
    'topbar-show-clock': 'dateMenu',
    'topbar-show-quick-settings': 'quickSettings',
    'topbar-show-keyboard': 'keyboard',
    'topbar-show-a11y': 'a11y',
});

export class TopBarController {
    /**
     * @param {object} settings - Gio.Settings de la extension.
     */
    constructor(settings) {
        this._settings = settings;
        this._hiddenActors = new Set();
        this._clockOrigin = null;
        this._styleOverridden = false;
        this._originalStyle = null;
        this._originalBoxStyle = null;
        this._panelOptions = null;
        this._overlapWatcher = null;
        this._handlerId = 0;
    }

    enable() {
        this._originalStyle = Main.panel.get_style();
        this._originalBoxStyle = Main.layoutManager.panelBox.get_style();
        this._handlerId = this._settings.connect('changed', (_settings, key) => {
            if (key.startsWith('topbar-'))
                this._apply();
        });
        this._apply();
    }

    disable() {
        if (this._handlerId) {
            this._settings.disconnect(this._handlerId);
            this._handlerId = 0;
        }
        this._restore();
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
    }

    _applyBackground() {
        const touching = this._overlapWatcher?.touching ?? false;
        Main.panel.set_style(buildPanelStyle(this._panelOptions, touching));
        Main.layoutManager.panelBox.set_style(buildPanelBoxStyle(this._panelOptions) || this._originalBoxStyle);
        this._styleOverridden = true;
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
            Main.panel.set_style(this._originalStyle);
            Main.layoutManager.panelBox.set_style(this._originalBoxStyle);
            this._styleOverridden = false;
        }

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
