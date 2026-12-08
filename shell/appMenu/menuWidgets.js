/**
 * Piezas visuales reutilizadas por los disenos del menu de aplicaciones:
 * filas, iconos de rejilla, titulos de seccion y las barras de partes
 * (usuario, favoritos, lugares, accesos y sesion) en horizontal, en
 * vertical o en columna.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {chunk, GENERIC_CATEGORY_ICON} from '../../core/appMenuModel.js';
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

/** Anchura de una celda de rejilla en stylesheet.css. */
const TILE_WIDTH = 92;
/** Margen horizontal entre el icono y el borde de la celda. */
const TILE_PADDING = 28;

/**
 * Celda de rejilla generica: icono grande con el nombre debajo.
 *
 * @param {Clutter.Actor} icon
 * @param {string} name
 * @param {number} iconSize - Para ensanchar la celda si el icono no cabe.
 * @param {() => void} onActivate
 * @returns {St.Button}
 */
export function gridTile(icon, name, iconSize, onActivate) {
    const box = makeBox(true, {style_class: 'wm-app-menu-tile-box'});
    icon.x_align = Clutter.ActorAlign.CENTER;
    box.add_child(icon);
    const label = new St.Label({text: name, x_align: Clutter.ActorAlign.CENTER, style_class: 'wm-app-menu-tile-label'});
    label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
    box.add_child(label);
    const button = activatableButton(box, 'wm-app-menu-tile', onActivate, name);
    button.x_expand = false;
    if (iconSize + TILE_PADDING > TILE_WIDTH)
        button.set_style(`width: ${iconSize + TILE_PADDING}px;`);
    return button;
}

/**
 * @param {object} record
 * @param {number} iconSize
 * @param {(record: object) => void} onActivate
 * @returns {St.Button} Icono grande con el nombre debajo.
 */
export function appTile(record, iconSize, onActivate) {
    return gridTile(record.app.create_icon_texture(iconSize), record.name, iconSize, () => onActivate(record));
}

/**
 * Rejilla de celdas en filas de `columns` elementos.
 *
 * @param {Array<St.Button>} tiles
 * @param {number} columns
 * @returns {St.BoxLayout}
 */
export function tileGrid(tiles, columns) {
    const grid = makeBox(true, {style_class: 'wm-app-menu-grid'});
    for (const rowTiles of chunk(tiles, columns)) {
        const row = makeBox(false, {style_class: 'wm-app-menu-grid-row'});
        rowTiles.forEach(tile => row.add_child(tile));
        grid.add_child(row);
    }
    return grid;
}

/**
 * Rejilla de iconos de aplicaciones en filas de `columns` elementos.
 *
 * @param {Array<object>} records
 * @param {{columns: number, iconSize: number, onActivate: (record: object) => void}} options
 * @returns {St.BoxLayout}
 */
export function appGrid(records, {columns, iconSize, onActivate}) {
    return tileGrid(records.map(record => appTile(record, iconSize, onActivate)), columns);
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
 * @param {number} [iconSize]
 * @returns {St.Button}
 */
export function iconButton(iconName, accessibleName, onClick, iconSize = 16) {
    const button = activatableButton(
        new St.Icon({icon_name: iconName, icon_size: iconSize}), 'wm-app-menu-icon-button', onClick, accessibleName);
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
 * @param {string} iconName
 * @param {string} label
 * @param {number} iconSize
 * @param {() => void} onActivate
 * @returns {St.Button} Fila con icono del tema y texto (lugares, accesos).
 */
export function iconRow(iconName, label, iconSize, onActivate) {
    const box = makeBox(false, {style_class: 'wm-app-menu-row-box'});
    box.add_child(new St.Icon({icon_name: iconName, icon_size: iconSize}));
    box.add_child(new St.Label({text: label, y_align: Clutter.ActorAlign.CENTER, x_expand: true}));
    return activatableButton(box, 'wm-app-menu-row', onActivate, label);
}

/**
 * @param {object} record
 * @param {number} iconSize
 * @param {(record: object) => void} onActivate
 * @returns {St.Button} Solo el icono de la aplicacion (barras de iconos).
 */
export function appIconButton(record, iconSize, onActivate) {
    const button = activatableButton(record.app.create_icon_texture(iconSize), 'wm-app-menu-icon-button',
        () => onActivate(record), record.name);
    button.x_expand = false;
    return button;
}

/**
 * @param {Array<string>} names - Alternativas; el tema usa la primera que tenga.
 * @param {number} iconSize
 * @returns {St.Icon}
 */
export function themedIcon(names, iconSize) {
    return new St.Icon({gicon: Gio.ThemedIcon.new_from_names([...names, GENERIC_CATEGORY_ICON]), icon_size: iconSize});
}

/**
 * @returns {string} Nombre real del usuario o, si no tiene, el de la cuenta.
 */
function userName() {
    return GLib.get_real_name() || GLib.get_user_name();
}

/**
 * @param {boolean} withName - Falso para mostrar solo el avatar.
 * @returns {St.BoxLayout}
 */
export function userBadge(withName) {
    const box = makeBox(false, {style_class: 'wm-app-menu-user-badge', y_align: Clutter.ActorAlign.CENTER});
    box.add_child(new St.Icon({icon_name: 'avatar-default-symbolic', style_class: 'wm-app-menu-avatar'}));
    if (withName)
        box.add_child(new St.Label({text: userName(), style_class: 'wm-app-menu-user', y_align: Clutter.ActorAlign.CENTER}));
    else
        box.accessible_name = userName();
    return box;
}

/**
 * @param {() => void} close - Cierra el menu antes de la accion.
 * @returns {Array<St.Button>} Botones de las acciones de sesion permitidas.
 */
export function sessionButtons(close) {
    const actions = SystemActions.getDefault();
    // Si la version no expone la propiedad, se muestra el boton.
    return SESSION_ACTIONS
        .filter(action => actions[action.available] !== false && typeof actions[action.run] === 'function')
        .map(action => iconButton(action.icon, action.label, () => {
            close();
            actions[action.run]();
        }));
}

/**
 * @typedef {object} PartsContext
 * @property {import('./menuLayouts.js').MenuOptions} options
 * @property {import('./appCatalog.js').AppCatalog} catalog
 * @property {(record: object) => void} launch - Cierra el menu y abre la aplicacion.
 * @property {(place: object) => void} openPlace - Cierra el menu y abre la carpeta.
 * @property {() => void} close
 */

/**
 * Quita las partes que el usuario ha desactivado en preferencias.
 *
 * @param {Array<string>} parts
 * @param {import('./menuLayouts.js').MenuOptions} options
 * @returns {Array<string>}
 */
function enabledParts(parts, options) {
    const enabled = {user: options.showUser, quicklinks: options.showQuickLinks, session: options.showSession};
    return parts.filter(part => enabled[part] ?? true);
}

/**
 * Barra horizontal (cabecera o pie): el usuario a la izquierda y el resto
 * de partes como iconos a la derecha.
 *
 * @param {Array<string>} parts
 * @param {PartsContext} context
 * @param {string} styleClass
 * @returns {St.BoxLayout | null} Null si no queda nada que mostrar.
 */
export function partsBar(parts, context, styleClass) {
    const visible = enabledParts(parts, context.options);
    if (visible.length === 0)
        return null;
    const bar = makeBox(false, {style_class: styleClass});
    if (visible.includes('user'))
        bar.add_child(userBadge(true));
    bar.add_child(new St.Widget({x_expand: true}));
    for (const part of visible.filter(name => name !== 'user'))
        partIcons(part, context, 16).forEach(button => bar.add_child(button));
    return bar;
}

/**
 * Barra vertical de iconos a la izquierda. La sesion va al fondo.
 *
 * @param {Array<string>} parts
 * @param {PartsContext} context
 * @returns {St.BoxLayout | null}
 */
export function partsRail(parts, context) {
    const visible = enabledParts(parts, context.options);
    if (visible.length === 0)
        return null;
    const rail = makeBox(true, {style_class: 'wm-app-menu-rail', y_expand: true});
    for (const part of visible) {
        if (part === 'session')
            rail.add_child(new St.Widget({y_expand: true}));
        if (part === 'user')
            rail.add_child(userBadge(false));
        else
            partIcons(part, context, 20).forEach(button => rail.add_child(button));
    }
    return rail;
}

/**
 * Columna derecha con texto: usuario, lugares y accesos en filas; la
 * sesion, en una fila de iconos al fondo.
 *
 * @param {Array<string>} parts
 * @param {PartsContext} context
 * @returns {St.BoxLayout | null}
 */
export function partsColumn(parts, context) {
    const visible = enabledParts(parts, context.options);
    if (visible.length === 0)
        return null;
    const column = makeBox(true, {style_class: 'wm-app-menu-column', y_expand: true});
    const iconSize = context.options.listIconSize;
    for (const part of visible) {
        if (part === 'user') {
            column.add_child(userBadge(true));
        } else if (part === 'places') {
            column.add_child(sectionTitle('Lugares'));
            for (const place of context.catalog.places())
                column.add_child(iconRow(place.icon, place.label, iconSize, () => context.openPlace(place)));
        } else if (part === 'quicklinks') {
            for (const link of context.catalog.quickLinks())
                column.add_child(iconRow(link.icon, link.label, iconSize, () => context.launch(link.record)));
        } else if (part === 'favorites') {
            for (const record of context.catalog.favorites())
                column.add_child(appRow(record, iconSize, context.launch));
        } else if (part === 'session') {
            column.add_child(new St.Widget({y_expand: true}));
            const row = makeBox(false, {style_class: 'wm-app-menu-session-row'});
            sessionButtons(context.close).forEach(button => row.add_child(button));
            column.add_child(row);
        }
    }
    return column;
}

/**
 * @param {string} part - Parte con iconos (no `user`).
 * @param {PartsContext} context
 * @param {number} iconSize
 * @returns {Array<St.Button>}
 */
function partIcons(part, context, iconSize) {
    switch (part) {
    case 'favorites':
        return context.catalog.favorites().map(record => appIconButton(record, iconSize + 4, context.launch));
    case 'places':
        return context.catalog.places().map(place => iconButton(place.icon, place.label, () => context.openPlace(place), iconSize));
    case 'quicklinks':
        return context.catalog.quickLinks().map(link => iconButton(link.icon, link.label, () => context.launch(link.record), iconSize));
    case 'session':
        return sessionButtons(context.close);
    default:
        return [];
    }
}
