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

    /** @returns {boolean} True si el widget ya se ha destruido. */
    get destroyed() {
        return this.actor === null;
    }

    /**
     * Ejecuta `callback` cada `seconds` segundos hasta que devuelva false o
     * se destruya el widget. Los temporizadores se eliminan siempre en
     * `destroy()` para no dejar fuentes de GLib vivas al desactivar.
     *
     * @param {number} seconds
     * @param {() => boolean} callback
     */
    addInterval(seconds, callback) {
        const sourceId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, seconds, () => {
            const keepRunning = callback();
            if (!keepRunning)
                this._sourceIds.delete(sourceId);
            return keepRunning ? GLib.SOURCE_CONTINUE : GLib.SOURCE_REMOVE;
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
