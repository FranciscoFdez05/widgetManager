/**
 * Adapter sobre el servicio D-Bus de extensiones de GNOME Shell para saber
 * si la extension del dock esta activa y activarla o desactivarla.
 *
 * Es el mismo mecanismo que usa la aplicacion Extensiones: si el usuario
 * desactiva alli el Ubuntu Dock, sus ajustes siguen existiendo pero no se
 * ve ningun dock hasta que se vuelve a activar.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

// Se pregunta a GNOME Shell y no al servicio `org.gnome.Shell.Extensions`:
// las preferencias se ejecutan dentro de ese servicio y se bloquearian
// esperandose a si mismas.
const BUS_NAME = 'org.gnome.Shell';
const OBJECT_PATH = '/org/gnome/Shell';
const INTERFACE_NAME = 'org.gnome.Shell.Extensions';
const CALL_TIMEOUT_MS = 5000;

/**
 * Extensiones de dock conocidas. Si ninguna esta activa se elige la primera
 * instalada: el Ubuntu Dock va antes porque es el que trae el sistema.
 */
export const DOCK_EXTENSION_UUIDS = Object.freeze([
    'ubuntu-dock@ubuntu.com',
    'dash-to-dock@micxgx.gmail.com',
]);

/** ExtensionState.ENABLED en GNOME 45 y ACTIVE desde 46: el valor es el mismo. */
const STATE_ACTIVE = 1;

export class DockExtension {
    /**
     * Busca la extension del dock instalada, priorizando la que este activa.
     *
     * @param {Gio.DBusConnection} [connection] - Bus de sesion; inyectable para tests.
     * @returns {DockExtension | null} Null si no hay ninguna instalada.
     * @throws {GLib.Error} Si GNOME Shell no responde por D-Bus.
     */
    static find(connection = Gio.DBus.session) {
        const installed = DOCK_EXTENSION_UUIDS
            .map(uuid => ({uuid, info: fetchInfo(connection, uuid)}))
            .filter(({info}) => info !== null);
        if (installed.length === 0)
            return null;
        const chosen = installed.find(({info}) => isActive(info)) ?? installed[0];
        return new DockExtension(connection, chosen.uuid, chosen.info);
    }

    /**
     * @param {Gio.DBusConnection} connection
     * @param {string} uuid
     * @param {object} info - Diccionario devuelto por GetExtensionInfo.
     */
    constructor(connection, uuid, info) {
        this._connection = connection;
        this.uuid = uuid;
        this._info = info;
    }

    /** @returns {string} Nombre visible de la extension. */
    get name() {
        return this._info.name ?? this.uuid;
    }

    /** @returns {boolean} */
    get active() {
        return isActive(this._info);
    }

    /** @returns {boolean} False si el administrador ha bloqueado los cambios. */
    get canChange() {
        return this._info.canChange ?? true;
    }

    /**
     * Pide a GNOME Shell que active o desactive la extension. El estado real
     * llega despues por la senal que se escucha con watch().
     *
     * @param {boolean} active
     * @returns {Promise<boolean>} True si GNOME Shell acepto el cambio.
     */
    setActive(active) {
        const method = active ? 'EnableExtension' : 'DisableExtension';
        return new Promise(resolve => {
            this._connection.call(BUS_NAME, OBJECT_PATH, INTERFACE_NAME, method,
                new GLib.Variant('(s)', [this.uuid]), new GLib.VariantType('(b)'),
                Gio.DBusCallFlags.NONE, CALL_TIMEOUT_MS, null, (connection, result) => {
                    try {
                        const [accepted] = connection.call_finish(result).deepUnpack();
                        resolve(accepted);
                    } catch (error) {
                        console.warn(`[widget-manager] No se pudo cambiar ${this.uuid}: ${error.message}`);
                        resolve(false);
                    }
                });
        });
    }

    /**
     * Avisa cada vez que cambia el estado de la extension (tambien si se
     * cambia desde la aplicacion Extensiones).
     *
     * @param {function(boolean): void} callback - Recibe si queda activa.
     * @returns {function(): void} Funcion para dejar de escuchar.
     */
    watch(callback) {
        const subscriptionId = this._connection.signal_subscribe(BUS_NAME, INTERFACE_NAME,
            'ExtensionStateChanged', OBJECT_PATH, null, Gio.DBusSignalFlags.NONE,
            (_connection, _sender, _path, _iface, _signal, parameters) => {
                const [uuid, info] = parameters.recursiveUnpack();
                if (uuid !== this.uuid)
                    return;
                this._info = info;
                callback(this.active);
            });
        return () => this._connection.signal_unsubscribe(subscriptionId);
    }
}

/**
 * @param {Gio.DBusConnection} connection
 * @param {string} uuid
 * @returns {object | null} Null si la extension no esta instalada.
 * @throws {GLib.Error} Si la llamada D-Bus falla.
 */
function fetchInfo(connection, uuid) {
    const reply = connection.call_sync(BUS_NAME, OBJECT_PATH, INTERFACE_NAME, 'GetExtensionInfo',
        new GLib.Variant('(s)', [uuid]), new GLib.VariantType('(a{sv})'),
        Gio.DBusCallFlags.NONE, CALL_TIMEOUT_MS, null);
    const [info] = reply.recursiveUnpack();
    // Una extension desconocida devuelve un diccionario vacio, no un error.
    return Object.keys(info).length > 0 ? info : null;
}

/**
 * @param {object} info
 * @returns {boolean}
 */
function isActive(info) {
    return info.state === STATE_ACTIVE;
}
