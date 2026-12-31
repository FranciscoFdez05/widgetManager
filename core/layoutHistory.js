/**
 * Historial de deshacer y rehacer de la disposicion. Modulo puro.
 *
 * Observa la clave guardada en lugar de las acciones: asi cubre tambien los
 * cambios hechos desde preferencias (otro proceso) y la carga de perfiles.
 * Vive en memoria, por lo que se vacia al desactivar la extension.
 */

import {LAYOUT_KEY} from './layoutStore.js';

const MAX_STEPS = 50;

export class LayoutHistory {
    /**
     * @param {object} settings - Gio.Settings o doble con get_string, set_string, connect y disconnect.
     * @param {number} [maxSteps]
     */
    constructor(settings, maxSteps = MAX_STEPS) {
        this._settings = settings;
        this._maxSteps = maxSteps;
        this._undo = [];
        this._redo = [];
        this._current = settings.get_string(LAYOUT_KEY);
        this._listeners = new Set();
        this._handlerId = settings.connect(`changed::${LAYOUT_KEY}`, () => this._record());
    }

    /** @returns {boolean} */
    get canUndo() {
        return this._undo.length > 0;
    }

    /** @returns {boolean} */
    get canRedo() {
        return this._redo.length > 0;
    }

    /**
     * Apunta el valor anterior cuando cambia el guardado. Los cambios que
     * escribe el propio historial llegan con `_current` ya actualizado y se
     * ignoran, sin depender de si la senal es sincrona o no.
     */
    _record() {
        const next = this._settings.get_string(LAYOUT_KEY);
        if (next === this._current)
            return;
        this._undo.push(this._current);
        if (this._undo.length > this._maxSteps)
            this._undo.shift();
        this._redo = [];
        this._current = next;
        this._notify();
    }

    /** @returns {boolean} True si habia algo que deshacer. */
    undo() {
        return this._travel(this._undo, this._redo);
    }

    /** @returns {boolean} True si habia algo que rehacer. */
    redo() {
        return this._travel(this._redo, this._undo);
    }

    /**
     * @param {Array<string>} from
     * @param {Array<string>} to
     * @returns {boolean}
     */
    _travel(from, to) {
        if (from.length === 0)
            return false;
        to.push(this._current);
        this._current = from.pop();
        this._settings.set_string(LAYOUT_KEY, this._current);
        this._notify();
        return true;
    }

    /**
     * @param {() => void} listener - Se llama al cambiar lo que se puede deshacer o rehacer.
     * @returns {() => void} Funcion que cancela la suscripcion.
     */
    subscribe(listener) {
        this._listeners.add(listener);
        return () => this._listeners.delete(listener);
    }

    _notify() {
        for (const listener of [...this._listeners])
            listener();
    }

    destroy() {
        this._settings.disconnect(this._handlerId);
        this._listeners.clear();
        this._undo = [];
        this._redo = [];
    }
}
