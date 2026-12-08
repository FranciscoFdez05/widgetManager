/**
 * Eventos del sistema que afectan a los widgets: vuelta de una suspension,
 * vuelta de la conexion de red y aplicaciones a pantalla completa.
 *
 * Patron Observer: una sola conexion a cada fuente del sistema, compartida
 * por todos los controladores que se suscriben, en lugar de que cada widget
 * conecte las suyas.
 */

import Gio from 'gi://Gio';

import * as LoginManager from 'resource:///org/gnome/shell/misc/loginManager.js';

/**
 * @typedef {object} SystemEventHandlers
 * @property {() => void} [onResume] - Al despertar de una suspension.
 * @property {() => void} [onNetworkRestored] - Al pasar de sin red a con red.
 * @property {() => void} [onFullscreenChanged] - Al cambiar la pantalla
 *   completa de algun monitor; consultar isMonitorInFullscreen().
 */

export class SystemEvents {
    constructor() {
        /** @type {Set<SystemEventHandlers>} */
        this._subscribers = new Set();
        this._loginManager = null;
        this._sleepHandlerId = 0;
        this._networkMonitor = null;
        this._networkHandlerId = 0;
        this._networkAvailable = true;
        this._fullscreenHandlerId = 0;
    }

    enable() {
        // Los temporizadores de GLib usan el reloj monotonico, que se para
        // durante la suspension: sin este aviso los datos seguirian viejos
        // hasta que venciera el intervalo completo.
        this._loginManager = LoginManager.getLoginManager();
        this._sleepHandlerId = this._loginManager.connect('prepare-for-sleep', (_manager, aboutToSuspend) => {
            if (!aboutToSuspend)
                this._emit('onResume');
        });

        this._networkMonitor = Gio.NetworkMonitor.get_default();
        this._networkAvailable = this._networkMonitor.network_available;
        // network-changed salta con cada cambio de rutas; solo interesa el
        // paso de sin red a con red.
        this._networkHandlerId = this._networkMonitor.connect('network-changed', (_monitor, available) => {
            const restored = available && !this._networkAvailable;
            this._networkAvailable = available;
            if (restored)
                this._emit('onNetworkRestored');
        });

        this._fullscreenHandlerId = global.display.connect('in-fullscreen-changed',
            () => this._emit('onFullscreenChanged'));
    }

    destroy() {
        if (this._sleepHandlerId)
            this._loginManager.disconnect(this._sleepHandlerId);
        if (this._networkHandlerId)
            this._networkMonitor.disconnect(this._networkHandlerId);
        if (this._fullscreenHandlerId)
            global.display.disconnect(this._fullscreenHandlerId);
        this._sleepHandlerId = 0;
        this._networkHandlerId = 0;
        this._fullscreenHandlerId = 0;
        this._loginManager = null;
        this._networkMonitor = null;
        this._subscribers.clear();
    }

    /**
     * @param {SystemEventHandlers} handlers
     * @returns {() => void} Funcion que cancela la suscripcion.
     */
    subscribe(handlers) {
        this._subscribers.add(handlers);
        return () => this._subscribers.delete(handlers);
    }

    /**
     * @param {number} monitorIndex
     * @returns {boolean} True si hay una ventana a pantalla completa en ese monitor.
     */
    isMonitorInFullscreen(monitorIndex) {
        return monitorIndex >= 0 && global.display.get_monitor_in_fullscreen(monitorIndex);
    }

    /**
     * Avisa a cada suscriptor por separado: un fallo en uno no debe impedir
     * que se avise a los demas.
     *
     * @param {keyof SystemEventHandlers} name
     */
    _emit(name) {
        for (const handlers of [...this._subscribers]) {
            try {
                handlers[name]?.();
            } catch (error) {
                console.error(`[widget-manager] Error al procesar ${name}: ${error.message}`);
            }
        }
    }
}
