/**
 * Adapter sobre MPRIS (D-Bus) para controlar reproductores multimedia.
 *
 * Detecta los reproductores que aparecen y desaparecen del bus de sesion,
 * expone su estado ya normalizado y envia las ordenes de reproduccion.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {MPRIS_PREFIX, parseMetadata} from '../core/mediaModel.js';

const MPRIS_PATH = '/org/mpris/MediaPlayer2';
const PLAYER_INTERFACE = 'org.mpris.MediaPlayer2.Player';
const DBUS_CALL_TIMEOUT_MS = 1000;

const PlayerProxy = Gio.DBusProxy.makeProxyWrapper(`
<node>
  <interface name="${PLAYER_INTERFACE}">
    <method name="PlayPause"/>
    <method name="Next"/>
    <method name="Previous"/>
    <property name="PlaybackStatus" type="s" access="read"/>
    <property name="Metadata" type="a{sv}" access="read"/>
    <property name="CanGoNext" type="b" access="read"/>
    <property name="CanGoPrevious" type="b" access="read"/>
    <property name="CanPlay" type="b" access="read"/>
    <property name="CanPause" type="b" access="read"/>
  </interface>
</node>`);

const RootProxy = Gio.DBusProxy.makeProxyWrapper(`
<node>
  <interface name="org.mpris.MediaPlayer2">
    <method name="Raise"/>
    <property name="Identity" type="s" access="read"/>
    <property name="CanRaise" type="b" access="read"/>
  </interface>
</node>`);

/**
 * @typedef {object} PlayerState
 * @property {string} busName
 * @property {string} identity - Nombre del reproductor (Spotify, Firefox...).
 * @property {string} status - Playing, Paused o Stopped.
 * @property {import('../core/mediaModel.js').TrackInfo} track
 * @property {boolean} canNext
 * @property {boolean} canPrevious
 * @property {boolean} canPlayPause
 */

/**
 * Crea un proxy de forma asincrona y lo devuelve como promesa.
 *
 * @param {Function} ProxyClass
 * @param {string} busName
 * @param {Gio.Cancellable} cancellable
 * @returns {Promise<Gio.DBusProxy>}
 */
function createProxy(ProxyClass, busName, cancellable) {
    return new Promise((resolve, reject) => {
        // El constructor devuelve el proxy al instante pero lo inicializa en
        // segundo plano; el callback indica cuando esta listo.
        new ProxyClass(Gio.DBus.session, busName, MPRIS_PATH, (proxy, error) => {
            if (error)
                reject(error);
            else
                resolve(proxy);
        }, cancellable);
    });
}

/**
 * @param {unknown} value
 * @returns {unknown} El valor sin envoltorios GLib.Variant.
 */
function unwrap(value) {
    return value instanceof GLib.Variant ? value.recursiveUnpack() : value;
}

export class MprisClient {
    /**
     * @param {() => void} onChange - Se llama cuando cambia cualquier reproductor.
     */
    constructor(onChange) {
        this._onChange = onChange;
        this._cancellable = new Gio.Cancellable();
        /** @type {Map<string, {player: Gio.DBusProxy, root: Gio.DBusProxy, handlerId: number}>} */
        this._players = new Map();
        this._pending = new Set();
        this._subscriptionId = 0;
    }

    start() {
        this._subscriptionId = Gio.DBus.session.signal_subscribe(
            'org.freedesktop.DBus', 'org.freedesktop.DBus', 'NameOwnerChanged', '/org/freedesktop/DBus',
            null, Gio.DBusSignalFlags.NONE,
            (_connection, _sender, _path, _iface, _signal, parameters) => {
                const [name, oldOwner, newOwner] = parameters.deepUnpack();
                if (!name.startsWith(MPRIS_PREFIX))
                    return;
                if (oldOwner)
                    this._removePlayer(name);
                if (newOwner)
                    this._addPlayer(name);
            });

        Gio.DBus.session.call(
            'org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames',
            null, new GLib.VariantType('(as)'), Gio.DBusCallFlags.NONE, DBUS_CALL_TIMEOUT_MS, this._cancellable,
            (connection, result) => {
                try {
                    const [names] = connection.call_finish(result).deepUnpack();
                    names.filter(name => name.startsWith(MPRIS_PREFIX)).forEach(name => this._addPlayer(name));
                } catch (error) {
                    if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                        console.warn(`[widget-manager] No se pudo listar los reproductores: ${error.message}`);
                }
            });
    }

    /**
     * @param {string} busName
     */
    async _addPlayer(busName) {
        if (this._players.has(busName) || this._pending.has(busName))
            return;
        this._pending.add(busName);
        try {
            const [player, root] = await Promise.all([
                createProxy(PlayerProxy, busName, this._cancellable),
                createProxy(RootProxy, busName, this._cancellable),
            ]);
            if (this._cancellable.is_cancelled() || !this._pending.has(busName))
                return;
            const handlerId = player.connect('g-properties-changed', () => this._onChange());
            this._players.set(busName, {player, root, handlerId});
            this._onChange();
        } catch (error) {
            // Algunos programas publican el nombre MPRIS sin implementar la interfaz.
            if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                console.debug(`[widget-manager] Reproductor ${busName} no disponible: ${error.message}`);
        } finally {
            this._pending.delete(busName);
        }
    }

    /**
     * @param {string} busName
     */
    _removePlayer(busName) {
        this._pending.delete(busName);
        const record = this._players.get(busName);
        if (!record)
            return;
        record.player.disconnect(record.handlerId);
        this._players.delete(busName);
        this._onChange();
    }

    /** @returns {Array<{busName: string, status: string}>} */
    listPlayers() {
        return [...this._players.entries()].map(([busName, {player}]) => ({
            busName,
            status: player.PlaybackStatus ?? 'Stopped',
        }));
    }

    /**
     * @param {string} busName
     * @returns {PlayerState | null}
     */
    getState(busName) {
        const record = this._players.get(busName);
        if (!record)
            return null;
        const {player, root} = record;
        const rawMetadata = player.Metadata ?? {};
        const metadata = Object.fromEntries(Object.entries(rawMetadata).map(([key, value]) => [key, unwrap(value)]));
        return {
            busName,
            identity: root.Identity ?? busName.slice(MPRIS_PREFIX.length),
            status: player.PlaybackStatus ?? 'Stopped',
            track: parseMetadata(metadata),
            canNext: Boolean(player.CanGoNext),
            canPrevious: Boolean(player.CanGoPrevious),
            canPlayPause: Boolean(player.CanPlay || player.CanPause),
        };
    }

    /**
     * La posicion no se notifica por senales (cambia continuamente), hay
     * que pedirla.
     *
     * @param {string} busName
     * @returns {Promise<number>} Microsegundos.
     */
    getPosition(busName) {
        return new Promise((resolve, reject) => {
            Gio.DBus.session.call(
                busName, MPRIS_PATH, 'org.freedesktop.DBus.Properties', 'Get',
                new GLib.Variant('(ss)', [PLAYER_INTERFACE, 'Position']), new GLib.VariantType('(v)'),
                Gio.DBusCallFlags.NONE, DBUS_CALL_TIMEOUT_MS, this._cancellable,
                (connection, result) => {
                    try {
                        const [value] = connection.call_finish(result).deepUnpack();
                        resolve(Number(value.deepUnpack()) || 0);
                    } catch (error) {
                        reject(error);
                    }
                });
        });
    }

    /**
     * @param {string} busName
     * @param {'PlayPause' | 'Next' | 'Previous'} command
     */
    send(busName, command) {
        const record = this._players.get(busName);
        record?.player[`${command}Async`]().catch(error =>
            console.warn(`[widget-manager] ${command} fallo en ${busName}: ${error.message}`));
    }

    /**
     * Trae al frente la ventana del reproductor.
     *
     * @param {string} busName
     */
    raise(busName) {
        const record = this._players.get(busName);
        if (record?.root.CanRaise) {
            record.root.RaiseAsync().catch(error =>
                console.warn(`[widget-manager] No se pudo mostrar ${busName}: ${error.message}`));
        }
    }

    destroy() {
        this._cancellable.cancel();
        if (this._subscriptionId) {
            Gio.DBus.session.signal_unsubscribe(this._subscriptionId);
            this._subscriptionId = 0;
        }
        for (const busName of [...this._players.keys()])
            this._removePlayer(busName);
        this._pending.clear();
    }
}
