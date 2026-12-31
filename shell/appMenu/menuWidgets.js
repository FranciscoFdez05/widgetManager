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

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';

import {_, N_} from '../../core/i18n.js';
import {chunk, GENERIC_CATEGORY_ICON} from '../../core/appMenuModel.js';
import {makeBox} from '../compat.js';

/** Icono de la accion de apagar, que tambien hace de boton unico de salida. */
const POWER_ICON = 'system-shutdown-symbolic';

/**
 * Acciones de sesion. `available` lee la propiedad de SystemActions que
 * indica si la accion esta permitida (por ejemplo, sin permiso de apagado).
 */
const SESSION_ACTIONS = Object.freeze([
    {label: N_('Bloquear'), icon: 'system-lock-screen-symbolic', available: 'canLockScreen', run: 'activateLockScreen'},
    {label: N_('Cerrar sesion'), icon: 'system-log-out-symbolic', available: 'canLogout', run: 'activateLogout'},
    {label: N_('Suspender'), icon: 'weather-clear-night-symbolic', available: 'canSuspend', run: 'activateSuspend'},
    {label: N_('Reiniciar'), icon: 'system-reboot-symbolic', available: 'canRestart', run: 'activateRestart'},
    {label: N_('Apagar'), icon: POWER_ICON, available: 'canPowerOff', run: 'activatePowerOff'},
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
 * @returns {St.BoxLayout} Avatar grande y centrado con el nombre debajo.
 */
export function userHero() {
    const box = makeBox(true, {style_class: 'wm-app-menu-hero', x_expand: true});
    box.add_child(new St.Icon({
        icon_name: 'avatar-default-symbolic',
        style_class: 'wm-app-menu-hero-avatar',
        x_align: Clutter.ActorAlign.CENTER,
    }));
    box.add_child(new St.Label({text: userName(), style_class: 'wm-app-menu-user', x_align: Clutter.ActorAlign.CENTER}));
    return box;
}

/**
 * @returns {Array<{label: string, icon: string, run: () => void}>} Acciones
 *     de sesion permitidas en este sistema.
 */
export function sessionActions() {
    const actions = SystemActions.getDefault();
    // Si la version no expone la propiedad, se muestra la accion.
    return SESSION_ACTIONS
        .filter(action => actions[action.available] !== false && typeof actions[action.run] === 'function')
        .map(action => ({label: _(action.label), icon: action.icon, run: () => actions[action.run]()}));
}

/**
 * @param {() => void} close - Cierra el menu antes de la accion.
 * @returns {Array<St.Button>} Botones de las acciones de sesion permitidas.
 */
export function sessionButtons(close) {
    return sessionActions().map(action => iconButton(action.icon, action.label, () => {
        close();
        action.run();
    }));
}

/**
 * @param {() => void} close
 * @returns {Array<St.Button>} Un solo boton de apagar, que abre el dialogo
 *     de GNOME con reiniciar y apagar; vacio si no se permite apagar.
 */
function powerButton(close) {
    const action = sessionActions().find(item => item.icon === POWER_ICON);
    return action ? [iconButton(action.icon, action.label, () => {
        close();
        action.run();
    })] : [];
}

/**
 * @param {() => void} close
 * @returns {St.Button} Enlace de texto a la vista de actividades.
 */
function activitiesLink(close) {
    const button = activatableButton(new St.Label({text: _('Actividades')}), 'wm-app-menu-link', () => {
        close();
        Main.overview.show();
    }, _('Actividades'));
    button.x_expand = false;
    return button;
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
    const enabled = {
        user: options.showUser,
        avatar: options.showUser,
        quicklinks: options.showQuickLinks,
        session: options.showSession,
        power: options.showSession,
    };
    return parts.filter(part => enabled[part] ?? true);
}

/**
 * @param {Array<string>} parts
 * @param {import('./menuLayouts.js').MenuOptions} options
 * @returns {Array<string>} Partes visibles; vacio si solo quedan separadores.
 */
function visibleParts(parts, options) {
    const visible = enabledParts(parts, options);
    return visible.every(part => part === 'spacer') ? [] : visible;
}

/**
 * Barra horizontal (cabecera, pie o junto al buscador). Las partes van en
 * el orden dado; `spacer` separa las de la izquierda de las de la derecha.
 *
 * @param {Array<string>} parts
 * @param {PartsContext} context
 * @param {string} styleClass
 * @returns {St.BoxLayout | null} Null si no queda nada que mostrar.
 */
export function partsBar(parts, context, styleClass) {
    const visible = visibleParts(parts, context.options);
    if (visible.length === 0)
        return null;
    const bar = makeBox(false, {style_class: styleClass});
    for (const part of visible) {
        if (part === 'spacer')
            bar.add_child(new St.Widget({x_expand: true}));
        else if (part === 'user')
            bar.add_child(userBadge(true));
        else if (part === 'avatar')
            bar.add_child(userHero());
        else
            partIcons(part, context, 16).forEach(button => bar.add_child(button));
    }
    return bar;
}

/**
 * Barra vertical de iconos a la izquierda.
 *
 * @param {Array<string>} parts
 * @param {PartsContext} context
 * @returns {St.BoxLayout | null}
 */
export function partsRail(parts, context) {
    const visible = visibleParts(parts, context.options);
    if (visible.length === 0)
        return null;
    const rail = makeBox(true, {style_class: 'wm-app-menu-rail', y_expand: true});
    // Sin centrar, el avatar (una caja horizontal) se pega a la izquierda
    // mientras los botones centran su icono: la columna queda torcida.
    const addCentered = actor => {
        actor.x_align = Clutter.ActorAlign.CENTER;
        rail.add_child(actor);
    };
    for (const part of visible) {
        if (part === 'spacer')
            rail.add_child(new St.Widget({y_expand: true}));
        else if (part === 'user' || part === 'avatar')
            addCentered(userBadge(false));
        else
            partIcons(part, context, 20).forEach(addCentered);
    }
    return rail;
}

/**
 * Columna con texto: usuario, lugares, accesos y favoritos en filas; la
 * sesion, en una fila de iconos.
 *
 * @param {Array<string>} parts
 * @param {PartsContext} context
 * @param {string} [styleClass] - Columna lateral o bloque bajo las categorias.
 * @returns {St.BoxLayout | null}
 */
export function partsColumn(parts, context, styleClass = 'wm-app-menu-column') {
    const visible = visibleParts(parts, context.options);
    if (visible.length === 0)
        return null;
    const column = makeBox(true, {style_class: styleClass, y_expand: true});
    const iconSize = context.options.listIconSize;
    for (const part of visible) {
        if (part === 'spacer') {
            column.add_child(new St.Widget({y_expand: true}));
        } else if (part === 'user') {
            column.add_child(userBadge(true));
        } else if (part === 'avatar') {
            column.add_child(userHero());
        } else if (part === 'places') {
            column.add_child(sectionTitle(_('Lugares')));
            for (const place of context.catalog.places())
                column.add_child(iconRow(place.icon, place.label, iconSize, () => context.openPlace(place)));
        } else if (part === 'quicklinks') {
            for (const link of context.catalog.quickLinks())
                column.add_child(iconRow(link.icon, link.label, iconSize, () => context.launch(link.record)));
        } else if (part === 'favorites') {
            for (const record of context.catalog.favorites())
                column.add_child(appRow(record, iconSize, context.launch));
        } else {
            const row = makeBox(false, {style_class: 'wm-app-menu-session-row', x_align: Clutter.ActorAlign.CENTER});
            partIcons(part, context, 16).forEach(button => row.add_child(button));
            column.add_child(row);
        }
    }
    return column;
}

/**
 * @param {string} part - Parte con iconos o enlace (no `user` ni `spacer`).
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
    case 'power':
        return powerButton(context.close);
    case 'activities':
        return [activitiesLink(context.close)];
    default:
        return [];
    }
}
