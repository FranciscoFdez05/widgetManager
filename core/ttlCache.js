/**
 * Cache en memoria con caducidad y tamano maximo. Modulo puro: el reloj se
 * inyecta para poder testearlo.
 */

export class TtlCache {
    /**
     * @param {object} [options]
     * @param {number} [options.maxEntries] - Al superarlo se descarta la entrada mas antigua.
     * @param {() => number} [options.now] - Reloj en milisegundos.
     * @throws {RangeError} Si maxEntries no es positivo.
     */
    constructor({maxEntries = 64, now = Date.now} = {}) {
        if (!(maxEntries > 0))
            throw new RangeError(`maxEntries debe ser positivo: ${maxEntries}`);
        this._maxEntries = maxEntries;
        this._now = now;
        // Map conserva el orden de insercion: la primera clave es la mas antigua.
        this._entries = new Map();
    }

    /**
     * @param {string} key
     * @returns {unknown} El valor o undefined si no existe o ha caducado.
     */
    get(key) {
        const entry = this._entries.get(key);
        if (!entry)
            return undefined;
        if (entry.expiresAt <= this._now()) {
            this._entries.delete(key);
            return undefined;
        }
        return entry.value;
    }

    /**
     * @param {string} key
     * @param {unknown} value
     * @param {number} ttlMs
     */
    set(key, value, ttlMs) {
        this._entries.delete(key);
        this._entries.set(key, {value, expiresAt: this._now() + ttlMs});
        while (this._entries.size > this._maxEntries)
            this._entries.delete(this._entries.keys().next().value);
    }

    clear() {
        this._entries.clear();
    }

    /** @returns {number} */
    get size() {
        return this._entries.size;
    }
}
