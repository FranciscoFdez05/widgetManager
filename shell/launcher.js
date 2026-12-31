/**
 * Apertura de aplicaciones y enlaces desde los widgets.
 */

import Gio from 'gi://Gio';
import Shell from 'gi://Shell';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_} from '../core/i18n.js';

/** Aplicaciones por defecto de cada widget, por orden de preferencia (deb, flatpak y snap). */
export const DEFAULT_APPS = Object.freeze({
    calendar: ['org.gnome.Calendar.desktop', 'gnome-calendar.desktop', 'org.gnome.Evolution.desktop'],
    clock: ['org.gnome.clocks.desktop', 'gnome-clocks.desktop'],
    weather: ['org.gnome.Weather.desktop', 'gnome-weather.desktop'],
    system: [
        'org.gnome.SystemMonitor.desktop',
        'gnome-system-monitor.desktop',
        'gnome-system-monitor_gnome-system-monitor.desktop',
        'org.gnome.Usage.desktop',
    ],
});

const SAFE_URI = /^https?:\/\//i;

export class Launcher {
    /**
     * Abre la primera aplicacion instalada de la lista. Si `preferredId`
     * esta indicado, se intenta antes que las de por defecto. Si no hay
     * ninguna y se da `fallbackUri`, se abre ese enlace en el navegador en
     * lugar de avisar.
     *
     * @param {string} preferredId - Id .desktop elegido por el usuario (puede estar vacio).
     * @param {Array<string>} fallbacks
     * @param {{fallbackUri?: string | null}} [options]
     * @returns {boolean} True si se abrio alguna aplicacion o el enlace.
     */
    launchApp(preferredId, fallbacks, {fallbackUri = null} = {}) {
        const appSystem = Shell.AppSystem.get_default();
        const candidates = [preferredId, ...fallbacks]
            .map(id => (id ?? '').trim())
            .filter(Boolean)
            .map(id => (id.endsWith('.desktop') ? id : `${id}.desktop`));

        for (const id of candidates) {
            const app = appSystem.lookup_app(id);
            if (app) {
                app.activate();
                return true;
            }
        }
        if (fallbackUri && this.openUri(fallbackUri))
            return true;
        Main.notify('Widget Manager', _`No se encontro ninguna de estas aplicaciones: ${candidates.join(', ')}`);
        return false;
    }

    /**
     * Abre un enlace web con el navegador predeterminado. Solo se aceptan
     * http(s): los enlaces vienen de feeds externos y no deben poder lanzar
     * otros manejadores (file:, ssh:, apt:...).
     *
     * @param {string} uri
     * @returns {boolean} True si se ha lanzado.
     */
    openUri(uri) {
        if (!SAFE_URI.test(uri ?? ''))
            return false;
        const context = global.create_app_launch_context(0, -1);
        Gio.AppInfo.launch_default_for_uri_async(uri, context, null, (_source, result) => {
            try {
                Gio.AppInfo.launch_default_for_uri_finish(result);
            } catch (error) {
                console.warn(`[widget-manager] No se pudo abrir ${uri}: ${error.message}`);
            }
        });
        return true;
    }
}
