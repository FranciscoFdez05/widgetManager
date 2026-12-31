/**
 * Lectura de las baterias del equipo y de sus perifericos con UPower.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {parsePowerDevice} from '../core/powerModel.js';

const UPOWER = 'org.freedesktop.UPower';
const UPOWER_PATH = '/org/freedesktop/UPower';
const DEVICE_INTERFACE = 'org.freedesktop.UPower.Device';
const TIMEOUT_MS = 5000;

/**
 * @param {string} path
 * @param {string} iface
 * @param {string} method
 * @param {GLib.Variant | null} params
 * @param {Gio.Cancellable} cancellable
 * @returns {Promise<Array<unknown>>} Respuesta desempaquetada.
 */
function call(path, iface, method, params, cancellable) {
    return new Promise((resolve, reject) => {
        Gio.DBus.system.call(UPOWER, path, iface, method, params, null,
            Gio.DBusCallFlags.NONE, TIMEOUT_MS, cancellable, (connection, result) => {
                try {
                    resolve(connection.call_finish(result).recursiveUnpack());
                } catch (error) {
                    reject(error);
                }
            });
    });
}

/**
 * @param {Gio.Cancellable} cancellable
 * @returns {Promise<Array<import('../core/powerModel.js').PowerDevice>>}
 * @throws {GLib.Error} Si UPower no responde (incluida la cancelacion).
 */
export async function readPowerDevices(cancellable) {
    const [paths] = await call(UPOWER_PATH, UPOWER, 'EnumerateDevices', null, cancellable);
    // Un periferico puede desconectarse entre las dos llamadas: se omite.
    const results = await Promise.allSettled(paths.map(path => call(path,
        'org.freedesktop.DBus.Properties', 'GetAll', new GLib.Variant('(s)', [DEVICE_INTERFACE]), cancellable)));
    return results
        .filter(({status}) => status === 'fulfilled')
        .map(({value: [properties]}) => parsePowerDevice(properties))
        .filter(device => device !== null);
}
