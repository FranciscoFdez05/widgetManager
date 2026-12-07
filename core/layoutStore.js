/**
 * Repositorio de la disposicion sobre GSettings.
 *
 * Recibe el objeto de ajustes por inyeccion (cualquier objeto con
 * get_string, set_string, connect y disconnect), de modo que no depende de
 * Gio y se puede testear con un doble.
 */

import {emptyLayout, LayoutError, parseLayout, serializeLayout} from './layoutModel.js';

export const LAYOUT_KEY = 'layout';

export class LayoutStore {
    /**
     * @param {object} settings - Gio.Settings del esquema de la extension.
     * @param {{warn: Function}} [logger] - Destino de los avisos.
     */
    constructor(settings, logger = console) {
        this._settings = settings;
        this._logger = logger;
    }

    /**
     * Lee la disposicion. Si esta corrupta, avisa y devuelve una vacia en
     * lugar de romper la extension; no sobrescribe lo guardado para que el
     * usuario pueda recuperarlo a mano.
     *
     * @returns {import('./layoutModel.js').Layout}
     */
    load() {
        try {
            return parseLayout(this._settings.get_string(LAYOUT_KEY));
        } catch (error) {
            if (!(error instanceof LayoutError))
                throw error;
            this._logger.warn(`[widget-manager] ${error.message}; se usa una disposicion vacia`);
            return emptyLayout();
        }
    }

    /**
     * Guarda la disposicion solo si ha cambiado, para no disparar
     * notificaciones (y redibujados) innecesarios.
     *
     * @param {import('./layoutModel.js').Layout} layout
     * @returns {boolean} True si se ha escrito.
     */
    save(layout) {
        const serialized = serializeLayout(layout);
        if (serialized === this._normalizedStored())
            return false;
        this._settings.set_string(LAYOUT_KEY, serialized);
        return true;
    }

    /**
     * Lo guardado, normalizado igual que al leer: lo escrito a mano o por
     * una version anterior puede no traer los valores por defecto y no debe
     * contar como cambio.
     *
     * @returns {string | null} Null si lo guardado no se puede interpretar.
     */
    _normalizedStored() {
        try {
            return serializeLayout(parseLayout(this._settings.get_string(LAYOUT_KEY)));
        } catch (error) {
            if (error instanceof LayoutError)
                return null;
            throw error;
        }
    }

    /**
     * Lee, transforma y guarda en un solo paso.
     *
     * @param {(layout: import('./layoutModel.js').Layout) => import('./layoutModel.js').Layout} transform
     * @returns {boolean} True si se ha escrito.
     */
    update(transform) {
        return this.save(transform(this.load()));
    }

    /**
     * @param {() => void} callback - Se llama cuando cambia la disposicion.
     * @returns {number} Id de la conexion, para `disconnect`.
     */
    connectChanged(callback) {
        return this._settings.connect(`changed::${LAYOUT_KEY}`, () => callback());
    }

    /**
     * @param {number} handlerId
     */
    disconnect(handlerId) {
        this._settings.disconnect(handlerId);
    }
}
