/**
 * Consulta asincrona del espacio de un sistema de ficheros.
 *
 * `query_filesystem_info` sincrono bloquea el hilo de la shell mientras
 * responde el sistema de ficheros: con un montaje de red caido (NFS, SMB)
 * puede congelar el escritorio entero. La version asincrona se ejecuta en un
 * hilo de GIO y la shell sigue respondiendo.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.File.prototype, 'query_filesystem_info_async');

const DISK_ATTRIBUTES = 'filesystem::size,filesystem::free';

/**
 * Lee el tamano y el espacio libre de la particion que contiene `path`.
 *
 * Una sola consulta a la vez por lector: si el sistema de ficheros no
 * responde, los ciclos siguientes no acumulan hilos bloqueados.
 */
export class DiskUsageReader {
    constructor() {
        this._pending = false;
    }

    /**
     * @param {string} path - Ruta dentro de la particion; vacia = `/`.
     * @param {Gio.Cancellable | null} cancellable
     * @returns {Promise<{size: number, free: number} | null>} Null si aun
     *   hay una consulta anterior sin responder.
     * @throws {GLib.Error} Si no se puede consultar (incluida la cancelacion).
     */
    async read(path, cancellable) {
        if (this._pending)
            return null;
        this._pending = true;
        try {
            const info = await Gio.File.new_for_path(path || '/')
                .query_filesystem_info_async(DISK_ATTRIBUTES, GLib.PRIORITY_LOW, cancellable);
            return {
                size: info.get_attribute_uint64('filesystem::size'),
                free: info.get_attribute_uint64('filesystem::free'),
            };
        } finally {
            this._pending = false;
        }
    }
}
