/**
 * Adapter sobre libsoup 3 para las peticiones de los widgets.
 *
 * Centraliza el timeout, el limite de tamano, la validacion de URL y una
 * cache con caducidad, de modo que varios widgets con la misma fuente (o el
 * mismo widget recreado al cambiar el tema) no repitan peticiones.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

import {TtlCache} from '../core/ttlCache.js';

Gio._promisify(Soup.Session.prototype, 'send_and_read_async');

const DEFAULT_TIMEOUT_SECONDS = 15;
// Nombre generico: no se envia ningun dato del usuario en las peticiones.
const USER_AGENT = 'widget-manager-gnome-extension';
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const ALLOWED_SCHEMES = new Set(['http', 'https']);
const decoder = new TextDecoder();

/** Error de dominio para respuestas no validas. */
export class HttpError extends Error {
    /**
     * @param {string} message
     * @param {number} [status] - Codigo HTTP, 0 si no hubo respuesta.
     */
    constructor(message, status = 0) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
    }
}

/**
 * @param {unknown} error
 * @returns {boolean} True si el error es una cancelacion (widget destruido).
 */
export function isCancelledError(error) {
    return error instanceof GLib.Error && error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED);
}

export class HttpClient {
    /**
     * @param {object} [options]
     * @param {number} [options.timeoutSeconds]
     * @param {TtlCache} [options.cache]
     */
    constructor({timeoutSeconds = DEFAULT_TIMEOUT_SECONDS, cache = new TtlCache({maxEntries: 64})} = {}) {
        this._session = new Soup.Session({timeout: timeoutSeconds, user_agent: USER_AGENT});
        this._cache = cache;
    }

    /**
     * @param {string} url
     * @param {object} [options]
     * @param {Gio.Cancellable | null} [options.cancellable]
     * @param {number} [options.cacheSeconds] - 0 desactiva la cache.
     * @returns {Promise<string>}
     * @throws {HttpError} Si la URL no es valida, el estado no es 2xx o la respuesta es demasiado grande.
     */
    async getText(url, {cancellable = null, cacheSeconds = 0} = {}) {
        if (cacheSeconds > 0) {
            const cached = this._cache.get(url);
            if (cached !== undefined)
                return cached;
        }
        const bytes = await this.getBytes(url, {cancellable});
        const text = decoder.decode(bytes.get_data() ?? new Uint8Array());
        if (cacheSeconds > 0)
            this._cache.set(url, text, cacheSeconds * 1000);
        return text;
    }

    /**
     * @param {string} url
     * @param {object} [options] - Igual que en getText.
     * @returns {Promise<unknown>}
     * @throws {HttpError} Ademas de los casos de getText, si no es JSON.
     */
    async getJson(url, options = {}) {
        const text = await this.getText(url, options);
        try {
            return JSON.parse(text);
        } catch {
            throw new HttpError(`Respuesta no JSON de ${hostOf(url)}`);
        }
    }

    /**
     * @param {string} url
     * @param {object} [options]
     * @param {Gio.Cancellable | null} [options.cancellable]
     * @returns {Promise<GLib.Bytes>}
     * @throws {HttpError}
     */
    async getBytes(url, {cancellable = null} = {}) {
        validateUrl(url);
        const message = Soup.Message.new('GET', url);
        if (!message)
            throw new HttpError(`URL no valida: ${url}`);

        const bytes = await this._session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable);
        const status = message.get_status();
        if (status < 200 || status >= 300)
            throw new HttpError(`HTTP ${status} en ${hostOf(url)}`, status);
        if (bytes.get_size() > MAX_RESPONSE_BYTES)
            throw new HttpError(`Respuesta demasiado grande de ${hostOf(url)}`);
        return bytes;
    }

    /** Cancela las peticiones en curso y vacia la cache. */
    destroy() {
        this._session.abort();
        this._cache.clear();
    }
}

/**
 * @param {string} url
 * @throws {HttpError} Si no es una URL http(s) valida.
 */
function validateUrl(url) {
    let scheme;
    try {
        scheme = GLib.Uri.parse(url, GLib.UriFlags.NONE).get_scheme();
    } catch {
        throw new HttpError(`URL no valida: ${url}`);
    }
    if (!ALLOWED_SCHEMES.has(scheme?.toLowerCase()))
        throw new HttpError(`Esquema no permitido: ${scheme}`);
}

/**
 * @param {string} url
 * @returns {string} Host para mensajes de error (sin la ruta ni la query).
 */
function hostOf(url) {
    try {
        return GLib.Uri.parse(url, GLib.UriFlags.NONE).get_host() ?? url;
    } catch {
        return url;
    }
}
