/**
 * Clase base de todos los widgets.
 *
 * Un widget dibuja su contenido, gestiona sus temporizadores y tareas
 * asincronas y, si quiere, reacciona al pulsar la tarjeta. La tarjeta, el
 * arrastre y el menu de edicion son responsabilidad de `shell/widgetFrame.js`.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {isCancelledError} from '../shell/httpClient.js';

/**
 * @typedef {object} WidgetServices
 * @property {import('../shell/httpClient.js').HttpClient} http
 * @property {import('../shell/geocoder.js').Geocoder} geocoder
 * @property {import('../shell/launcher.js').Launcher} launcher
 * @property {import('../shell/systemEvents.js').SystemEvents} systemEvents
 */

/**
 * @typedef {object} WidgetContext
 * @property {import('../core/layoutModel.js').WidgetEntry} entry - Datos guardados del widget.
 * @property {import('../core/theme.js').Theme} theme - Tema ya combinado con el estilo propio.
 * @property {object} settings - Gio.Settings de la extension (solo lectura para los widgets).
 * @property {{width: number, height: number}} size - Tamano en pixeles de la tarjeta.
 * @property {(patch: object) => void} saveConfig - Guarda cambios en `entry.config`.
 * @property {WidgetServices} services - Servicios compartidos (red, lanzador...).
 */

export class BaseWidget {
    /**
     * @param {WidgetContext} context
     */
    constructor(context) {
        this.entry = context.entry;
        this.config = context.entry.config;
        // Modelo de presentacion; buildContent() lo consulta para decidir
        // que dibujar. Un cambio de modelo recrea el widget.
        this.variant = context.entry.variant;
        this.theme = context.theme;
        this.settings = context.settings;
        this.size = context.size;
        this.saveConfig = context.saveConfig;
        this.services = context.services;
        // Se cancela al destruir el widget para que las respuestas de red
        // que lleguen tarde no toquen actores ya destruidos.
        this.cancellable = new Gio.Cancellable();
        this._sourceIds = new Set();
        /** @type {Map<string, number>} Tareas de scheduleOnce() por nombre. */
        this._scheduled = new Map();
        this._paused = false;
        // Algun ciclo se salto durante la pausa: al reanudar hay que
        // refrescar para no mostrar datos viejos.
        this._missedTick = false;
        this.actor = this.buildContent();
    }

    /**
     * Crea el actor raiz del contenido. Las subclases deben implementarlo.
     *
     * @returns {import('gi://Clutter').default.Actor}
     * @throws {Error} Si la subclase no lo implementa.
     */
    buildContent() {
        throw new Error(`${this.constructor.name} debe implementar buildContent()`);
    }

    /** Arranca temporizadores y primera actualizacion. Opcional. */
    start() {}

    /**
     * True si pulsar la tarjeta hace algo. Las subclases que lo activen
     * deben implementar `activate()`.
     *
     * @returns {boolean}
     */
    get activatable() {
        return false;
    }

    /** Accion al pulsar la tarjeta (fuera de modo edicion). */
    activate() {}

    /**
     * Vuelve a leer los datos ya, fuera de su ciclo. Se llama al despertar
     * de una suspension, al reanudar tras una pausa en la que se salto algun
     * ciclo y, si `usesNetwork`, al volver la conexion. Opcional.
     */
    refresh() {}

    /**
     * True si el widget descarga datos de la red y debe refrescarse cuando
     * vuelve la conexion.
     *
     * @returns {boolean}
     */
    get usesNetwork() {
        return false;
    }

    /** @returns {boolean} True si el widget ya se ha destruido. */
    get destroyed() {
        return this.actor === null;
    }

    /** @returns {boolean} True mientras los ciclos pausables no se ejecutan. */
    get paused() {
        return this._paused;
    }

    /**
     * Pausa o reanuda los ciclos pausables, por ejemplo mientras una
     * aplicacion a pantalla completa tapa el escritorio y nadie ve los
     * widgets. Al reanudar se refresca si se salto algun ciclo.
     *
     * @param {boolean} paused
     */
    setPaused(paused) {
        if (paused === this._paused || this.destroyed)
            return;
        this._paused = paused;
        if (!paused && this._missedTick) {
            this._missedTick = false;
            this.refresh();
        }
    }

    /**
     * Ejecuta `callback` cada `seconds` segundos hasta que devuelva false o
     * se destruya el widget. Los temporizadores se eliminan siempre en
     * `destroy()` para no dejar fuentes de GLib vivas al desactivar.
     *
     * Mientras el widget esta en pausa los ciclos pausables no llaman a
     * `callback` pero el temporizador sigue vivo; los que no deben perder
     * ningun ciclo (una cuenta atras que avisa al terminar) se crean con
     * `pausable: false`.
     *
     * @param {number} seconds
     * @param {() => boolean} callback
     * @param {object} [options]
     * @param {boolean} [options.pausable=true]
     * @returns {number} Id del temporizador, para removeInterval().
     */
    addInterval(seconds, callback, {pausable = true} = {}) {
        const sourceId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            if (pausable && this._paused) {
                this._missedTick = true;
                return GLib.SOURCE_CONTINUE;
            }
            const keepRunning = callback();
            if (!keepRunning)
                this._sourceIds.delete(sourceId);
            return keepRunning ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
        });
        this._sourceIds.add(sourceId);
        return sourceId;
    }

    /**
     * Elimina un temporizador creado con addInterval(). Ignora ids ya
     * terminados o 0, asi que se puede llamar sin comprobar antes.
     *
     * @param {number} sourceId
     */
    removeInterval(sourceId) {
        if (!this._sourceIds.delete(sourceId))
            return;
        GLib.source_remove(sourceId);
    }

    /**
     * Programa una sola ejecucion de `callback` sustituyendo la anterior
     * del mismo nombre. Evita que un refresco fuera de ciclo deje dos
     * cadenas de recarga en paralelo.
     *
     * @param {string} name - Identifica la tarea, por ejemplo `load`.
     * @param {number} seconds
     * @param {() => void} callback
     */
    scheduleOnce(name, seconds, callback) {
        this.removeInterval(this._scheduled.get(name) ?? 0);
        const sourceId = this.addInterval(seconds, () => {
            this._scheduled.delete(name);
            callback();
            return false;
        });
        this._scheduled.set(name, sourceId);
    }

    /**
     * Ejecuta `callback` una vez, fuera del manejador de evento actual. Hace
     * falta cuando la accion recrea el widget y destruye el actor pulsado.
     *
     * @param {() => void} callback
     */
    runIdle(callback) {
        const sourceId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._sourceIds.delete(sourceId);
            callback();
            return GLib.SOURCE_REMOVE;
        });
        this._sourceIds.add(sourceId);
    }

    /**
     * Ejecuta una tarea asincrona ignorando las cancelaciones y pasando el
     * resto de errores a `onError`, siempre que el widget siga vivo.
     *
     * @param {() => Promise<void>} task
     * @param {(error: Error) => void} onError
     */
    runTask(task, onError) {
        task().catch(error => {
            if (this.destroyed || isCancelledError(error))
                return;
            onError(error);
        });
    }

    /** Libera temporizadores, tareas pendientes y actores. */
    destroy() {
        this.cancellable.cancel();
        for (const sourceId of this._sourceIds)
            GLib.source_remove(sourceId);
        this._sourceIds.clear();
        this.actor?.destroy();
        this.actor = null;
    }
}
