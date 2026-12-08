/**
 * Boton de la barra superior que abre el menu de aplicaciones.
 *
 * Con el diseno `overview` no hay menu propio: el boton abre la cuadricula
 * de aplicaciones de GNOME. Con `runner` el menu se abre en el centro de
 * la barra y con `raven` ocupa toda la altura de la pantalla.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';

import {layoutSpec, menuWidthFor} from '../../core/appMenuModel.js';
import {buildMenuStyle} from '../../core/shellStyles.js';
import {makeBox} from '../compat.js';
import {createMenuLayout} from './menuLayouts.js';

const FALLBACK_ICON = 'view-app-grid-symbolic';
/** Hueco que se deja bajo el menu lateral para que no toque el borde. */
const SIDE_MENU_MARGIN = 24;

export const AppMenuButton = GObject.registerClass(
class AppMenuButton extends PanelMenu.Button {
    /**
     * @param {object} params
     * @param {import('./appCatalog.js').AppCatalog} params.catalog
     * @param {ReturnType<import('../../core/appMenuModel.js').readMenuOptions>} params.options
     * @param {import('../../core/shellStyles.js').MenuTheme} params.theme
     */
    _init({catalog, options, theme}) {
        const spec = layoutSpec(options.layout);
        const overviewMode = spec.kind === 'overview';
        super._init(0.5, 'Menu de aplicaciones', overviewMode);
        this._overviewMode = overviewMode;
        this._focusIdleId = 0;
        this._monitorsHandlerId = 0;
        this._anchor = null;
        this._layout = null;

        this.add_child(buildButtonContent(options));
        this.connect('destroy', () => this._onDestroy());
        if (this._overviewMode)
            return;

        this.menu.actor.add_style_class_name('wm-app-menu');
        this.menu.box.set_style(buildMenuStyle(theme));
        this._layout = createMenuLayout({
            catalog,
            options: {
                ...options,
                width: menuWidthFor(spec, options.width),
                height: spec.geometry === 'side' ? sideMenuHeight(options.height) : options.height,
            },
            spec,
            close: () => this.menu.close(),
        });
        this.menu.box.add_child(this._layout.actor);
        if (spec.geometry === 'centered')
            this._centerMenu();

        this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen)
                this._onOpen();
        });
    }

    /** Abre o cierra el menu (o la cuadricula de aplicaciones). */
    toggle() {
        if (this._overviewMode)
            toggleAppGrid();
        else
            this.menu.toggle();
    }

    /**
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    vfunc_event(event) {
        if (this._overviewMode) {
            const type = event.type();
            if (type === Clutter.EventType.BUTTON_PRESS || type === Clutter.EventType.TOUCH_BEGIN) {
                toggleAppGrid();
                return Clutter.EVENT_STOP;
            }
            return Clutter.EVENT_PROPAGATE;
        }
        return super.vfunc_event(event);
    }

    /**
     * El menu se coloca junto a su `sourceActor`; se le da un ancla invisible
     * en el centro de la barra del monitor principal. Se coloca antes de
     * abrir porque el menu toma la posicion del ancla al abrirse.
     */
    _centerMenu() {
        this._anchor = new St.Widget({width: 1, height: 1, opacity: 0, reactive: false});
        Main.layoutManager.uiGroup.add_child(this._anchor);
        this.menu.sourceActor = this._anchor;
        this._placeAnchor();
        this._monitorsHandlerId = Main.layoutManager.connect('monitors-changed', () => this._placeAnchor());
    }

    _placeAnchor() {
        const monitor = Main.layoutManager.primaryMonitor;
        if (monitor)
            this._anchor.set_position(monitor.x + Math.floor(monitor.width / 2), monitor.y + Main.panel.height - 1);
    }

    _onOpen() {
        this._layout.refresh();
        const entry = this._layout.searchEntry;
        if (!entry)
            return;
        // El gestor de menus coloca el foco tras emitir la senal; se espera
        // a que termine para que el buscador reciba lo que se escriba.
        this._cancelFocus();
        this._focusIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._focusIdleId = 0;
            entry.grab_key_focus();
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelFocus() {
        if (this._focusIdleId) {
            GLib.source_remove(this._focusIdleId);
            this._focusIdleId = 0;
        }
    }

    _onDestroy() {
        this._cancelFocus();
        if (this._monitorsHandlerId) {
            Main.layoutManager.disconnect(this._monitorsHandlerId);
            this._monitorsHandlerId = 0;
        }
        this._anchor?.destroy();
        this._anchor = null;
    }
});

/**
 * Abre la cuadricula de aplicaciones o cierra la vista general si ya esta.
 */
function toggleAppGrid() {
    if (Main.overview.visible)
        Main.overview.hide();
    else
        Main.overview.showApps();
}

/**
 * @param {number} fallback - Altura configurada, por si no hay monitor.
 * @returns {number} Alto disponible bajo la barra en el monitor principal.
 */
function sideMenuHeight(fallback) {
    const monitor = Main.layoutManager.primaryMonitor;
    if (!monitor)
        return fallback;
    return monitor.height - Main.panel.height - SIDE_MENU_MARGIN;
}

/**
 * @param {{showIcon: boolean, icon: string, label: string}} options
 * @returns {St.BoxLayout}
 */
function buildButtonContent({showIcon, icon, label}) {
    const box = makeBox(false, {style_class: 'panel-status-menu-box'});
    // Sin icono ni texto el boton seria invisible: se fuerza el icono.
    if (showIcon || !label)
        box.add_child(new St.Icon({gicon: resolveIcon(icon), style_class: 'system-status-icon'}));
    if (label)
        box.add_child(new St.Label({text: label, y_align: Clutter.ActorAlign.CENTER}));
    return box;
}

/**
 * Acepta un nombre de icono del tema o una ruta a una imagen.
 *
 * @param {string} value
 * @returns {Gio.Icon}
 */
function resolveIcon(value) {
    if (!value)
        return Gio.ThemedIcon.new(FALLBACK_ICON);
    try {
        return Gio.icon_new_for_string(value);
    } catch (error) {
        console.warn(`[widget-manager] Icono no valido "${value}": ${error.message}`);
        return Gio.ThemedIcon.new(FALLBACK_ICON);
    }
}
