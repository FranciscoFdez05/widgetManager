/**
 * Vista de la disposicion limitada a los widgets de un monitor. Modulo puro.
 *
 * Los widgets sin campo `monitor` pertenecen al principal. Cada monitor
 * tiene su rejilla, asi que las colisiones y las acciones globales solo
 * deben tener en cuenta sus propios widgets.
 */

/**
 * @param {import('./layoutModel.js').WidgetEntry} entry
 * @param {number} mainIndex - Monitor elegido como principal para los widgets.
 * @returns {number}
 */
export function monitorOf(entry, mainIndex) {
    return entry.monitor ?? mainIndex;
}

export class MonitorStore {
    /**
     * @param {import('./layoutStore.js').LayoutStore} store
     * @param {number} index - Monitor de esta vista.
     * @param {() => number} getMainIndex
     */
    constructor(store, index, getMainIndex) {
        this._store = store;
        this._index = index;
        this._getMainIndex = getMainIndex;
    }

    /**
     * @param {import('./layoutModel.js').WidgetEntry} entry
     * @returns {boolean}
     */
    _isMine(entry) {
        return monitorOf(entry, this._getMainIndex()) === this._index;
    }

    /** @returns {import('./layoutModel.js').Layout} Solo los widgets de este monitor. */
    load() {
        const layout = this._store.load();
        return {...layout, widgets: layout.widgets.filter(entry => this._isMine(entry))};
    }

    /**
     * Aplica la transformacion a los widgets de este monitor y conserva los
     * demas sin tocarlos.
     *
     * @param {(layout: import('./layoutModel.js').Layout) => import('./layoutModel.js').Layout} transform
     * @returns {boolean} True si se ha escrito.
     */
    update(transform) {
        return this._store.update(layout => {
            const mine = layout.widgets.filter(entry => this._isMine(entry));
            const own = {...layout, widgets: mine};
            const result = transform(own);
            if (result === own)
                return layout;
            // Un widget nuevo nace sin monitor: se le asigna el de esta vista.
            const mainIndex = this._getMainIndex();
            const widgets = result.widgets.map(entry =>
                (monitorOf(entry, mainIndex) === this._index || mine.some(({id}) => id === entry.id)
                    ? entry
                    : {...entry, monitor: this._index}));
            // Los de otros monitores conservan su sitio en la lista: moverlos
            // contaria como un cambio aunque no se haya tocado nada.
            const pending = [...widgets];
            const merged = layout.widgets.flatMap(entry => {
                if (!this._isMine(entry))
                    return [entry];
                return pending.length > 0 ? [pending.shift()] : [];
            });
            return {...result, widgets: [...merged, ...pending]};
        });
    }

    /**
     * @param {() => void} callback
     * @returns {number}
     */
    connectChanged(callback) {
        return this._store.connectChanged(callback);
    }

    /**
     * @param {number} handlerId
     */
    disconnect(handlerId) {
        this._store.disconnect(handlerId);
    }
}
