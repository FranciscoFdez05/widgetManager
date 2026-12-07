/**
 * Piezas visuales reutilizadas por los disenos del menu de aplicaciones:
 * filas, iconos de rejilla, titulos de seccion y barra inferior.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {chunk} from '../../core/appMenuModel.js';
import {makeBox} from '../compat.js';

/**
 * Acciones de sesion. `available` lee la propiedad de SystemActions que
 * indica si la accion esta permitida (por ejemplo, sin permiso de apagado).
 */
const SESSION_ACTIONS = Object.freeze([
    {label: 'Bloquear', icon: 'system-lock-screen-symbolic', available: 'canLockScreen', run: 'activateLockScreen'},
    {label: 'Cerrar sesion', icon: 'system-log-out-symbolic', available: 'canLogout', run: 'activateLogout'},
    {label: 'Suspender', icon: 'weather-clear-night-symbolic', available: 'canSuspend', run: 'activateSuspend'},
    {label: 'Reiniciar', icon: 'system-reboot-symbolic', available: 'canRestart', run: 'activateRestart'},
    {label: 'Apagar', icon: 'system-shutdown-symbolic', available: 'canPowerOff', run: 'activatePowerOff'},
]);

/**
 * @param {object} record - Registro con `app` (Shell.App) y `name`.
 * @param {number} iconSize
 * @param {(record: object) => void} onActivate
 * @returns {St.Button} Fila horizontal: icono y nombre.
 */
export function appRow(record, iconSize, onActivate) {
    const box = makeBox(false, {style_class: 'wm-app-menu-row-box'});
    box.add_child(record.app.create_icon_texture(iconSize));
    box.add_child(new St.Label({text: record.name, y_align: Clutter.ActorAlign.CENTER, x_expand: true}));
    return activatableButton(box, 'wm-app-menu-row', () => onActivate(record), record.name);
}

/**
 * @param {object} record
 * @param {number} iconSize
 * @param {(record: object) => void} onActivate
 * @returns {St.Button} Icono grande con el nombre debajo.
 */
export function appTile(record, iconSize, onActivate) {
    const box = makeBox(true, {style_class: 'wm-app-menu-tile-box'});
    const icon = record.app.create_icon_texture(iconSize);
    icon.x_align = Clutter.ActorAlign.CENTER;
    box.add_child(icon);
    const label = new St.Label({text: record.name, x_align: Clutter.ActorAlign.CENTER, style_class: 'wm-app-menu-tile-label'});
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    box.add_child(label);
    const button = activatableButton(box, 'wm-app-menu-tile', () => onActivate(record), record.name);
    button.x_expand = false;
    return button;
}

/**
 * Rejilla de iconos en filas de `columns` elementos.
 *
 * @param {Array<object>} records
 * @param {{columns: number, iconSize: number, onActivate: (record: object) => void}} options
 * @returns {St.BoxLayout}
 */
export function appGrid(records, {columns, iconSize, onActivate}) {
    const grid = makeBox(true, {style_class: 'wm-app-menu-grid'});
    for (const rowRecords of chunk(records, columns)) {
        const row = makeBox(false, {style_class: 'wm-app-menu-grid-row'});
        rowRecords.forEach(record => row.add_child(appTile(record, iconSize, onActivate)));
        grid.add_child(row);
    }
    return grid;
}

/**
 * @param {string} text
 * @returns {St.Label}
 */
export function sectionTitle(text) {
    return new St.Label({text, style_class: 'wm-app-menu-section-title'});
}

/**
 * @param {string} text
 * @returns {St.Label}
 */
export function emptyLabel(text) {
    return new St.Label({text, style_class: 'wm-app-menu-empty', x_align: Clutter.ActorAlign.CENTER});
}

/**
 * @param {string} iconName
 * @param {string} accessibleName - Tambien se usa como tooltip textual.
 * @param {() => void} onClick
 * @returns {St.Button}
 */
export function iconButton(iconName, accessibleName, onClick) {
    const button = activatableButton(
        new St.Icon({icon_name: iconName, icon_size: 16}), 'wm-app-menu-icon-button', onClick, accessibleName);
    button.x_expand = false;
    return button;
}

/**
 * @param {Clutter.Actor} child
 * @param {string} styleClass
 * @param {() => void} onClick
 * @param {string} accessibleName
 * @returns {St.Button}
 */
export function activatableButton(child, styleClass, onClick, accessibleName) {
    const button = new St.Button({
        child,
        style_class: styleClass,
        can_focus: true,
        reactive: true,
        track_hover: true,
        x_expand: true,
        accessible_name: accessibleName,
    });
    button.connect('clicked', () => onClick());
    return button;
}

/**
 * Barra inferior: usuario, accesos rapidos y acciones de sesion.
 *
 * @param {object} params
 * @param {boolean} params.showUser
 * @param {Array<{label: string, icon: string, record: object}>} params.quickLinks - Vacio para ocultarlos.
 * @param {boolean} params.showSession
 * @param {(record: object) => void} params.onLaunch
 * @param {() => void} params.close - Cierra el menu antes de una accion de sesion.
 * @returns {St.BoxLayout | null} Null si no hay nada que mostrar.
 */
export function footerBar({showUser, quickLinks, showSession, onLaunch, close}) {
    const footer = makeBox(false, {style_class: 'wm-app-menu-footer'});
    if (showUser) {
        footer.add_child(new St.Label({
            text: GLib.get_real_name() || GLib.get_user_name(),
            style_class: 'wm-app-menu-user',
            y_align: Clutter.ActorAlign.CENTER,
        }));
    }
    footer.add_child(new St.Widget({x_expand: true}));

    for (const link of quickLinks)
        footer.add_child(iconButton(link.icon, link.label, () => onLaunch(link.record)));

    if (showSession) {
        const actions = SystemActions.getDefault();
        for (const action of SESSION_ACTIONS) {
            // Si la version no expone la propiedad, se muestra el boton.
            if (actions[action.available] === false || typeof actions[action.run] !== 'function')
                continue;
            footer.add_child(iconButton(action.icon, action.label, () => {
                close();
                actions[action.run]();
            }));
        }
    }
    return footer.get_n_children() > 1 ? footer : null;
}
