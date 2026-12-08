/**
 * Detecta si alguna ventana visible del monitor principal toca la barra
 * superior, para la transparencia dinamica.
 *
 * Escucha los eventos de ventana de la shell y agrupa las comprobaciones en
 * un idle: una maximizacion emite varias senales seguidas y basta con
 * evaluar una vez al final.
 */

import GLib from 'gi://GLib';
import Meta from 'gi://Meta';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {isTouchingPanel} from '../core/shellStyles.js';

const WM_SIGNALS = ['size-changed', 'switch-workspace', 'minimize', 'unminimize', 'map', 'destroy'];
const DISPLAY_SIGNALS = ['restacked', 'grab-op-end'];

/** Tipos de ventana que no cuentan (escritorio, menus emergentes...). */
const IGNORED_WINDOW_TYPES = new Set([Meta.WindowType.DESKTOP, Meta.WindowType.DOCK]);

export class WindowOverlapWatcher {
    /**
     * @param {(touching: boolean) => void} onChange - Se llama solo cuando cambia el estado.
     */
    constructor(onChange) {
        this._onChange = onChange;
        this._touching = false;
        this._signalIds = [];
        this._idleId = 0;
    }

    /** @returns {boolean} Ultimo estado calculado. */
    get touching() {
        return this._touching;
    }

    enable() {
        for (const signal of WM_SIGNALS)
            this._signalIds.push([global.window_manager, global.window_manager.connect(signal, () => this._schedule())]);
        for (const signal of DISPLAY_SIGNALS)
            this._signalIds.push([global.display, global.display.connect(signal, () => this._schedule())]);
        this._touching = this._compute();
    }

    disable() {
        for (const [object, handlerId] of this._signalIds)
            object.disconnect(handlerId);
        this._signalIds = [];
        if (this._idleId) {
            GLib.source_remove(this._idleId);
            this._idleId = 0;
        }
    }

    _schedule() {
        if (this._idleId)
            return;
        this._idleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._idleId = 0;
            const touching = this._compute();
            if (touching !== this._touching) {
                this._touching = touching;
                this._onChange(touching);
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    /** @returns {boolean} */
    _compute() {
        const panelBox = Main.layoutManager.panelBox;
        const [, panelY] = panelBox.get_transformed_position();
        const panelBottom = panelY + panelBox.height;
        const primaryIndex = Main.layoutManager.primaryIndex;
        const workspace = global.workspace_manager.get_active_workspace();

        return workspace.list_windows().some(window =>
            window.get_monitor() === primaryIndex &&
            !window.minimized &&
            window.showing_on_its_workspace() &&
            !IGNORED_WINDOW_TYPES.has(window.get_window_type()) &&
            // Desktop Icons NG pinta el escritorio con una ventana NORMAL a
            // pantalla completa que solo se distingue por saltarse la barra de
            // tareas; sin este filtro la barra se veria siempre "tocada".
            !window.is_skip_taskbar() &&
            isTouchingPanel(window.get_frame_rect(), panelBottom));
    }
}
