/**
 * Resolucion de nombres de ciudad a coordenadas con Open-Meteo.
 */

import {_} from '../core/i18n.js';
import {buildGeocodingUrl, parseGeocoding} from '../core/weatherModel.js';

// Las coordenadas de una ciudad no cambian: se cachean un dia completo.
const GEOCODING_CACHE_SECONDS = 86400;

/** Error de dominio cuando la ciudad no existe. */
export class PlaceNotFoundError extends Error {
    /**
     * @param {string} city
     */
    constructor(city) {
        super(_`No se encuentra la ciudad "${city}"`);
        this.name = 'PlaceNotFoundError';
    }
}

export class Geocoder {
    /**
     * @param {import('./httpClient.js').HttpClient} http
     */
    constructor(http) {
        this._http = http;
    }

    /**
     * @param {string} city
     * @param {Gio.Cancellable | null} [cancellable]
     * @returns {Promise<import('../core/weatherModel.js').Place>}
     * @throws {PlaceNotFoundError} Si no hay resultados.
     */
    async resolve(city, cancellable = null) {
        const json = await this._http.getJson(buildGeocodingUrl(city), {
            cancellable,
            cacheSeconds: GEOCODING_CACHE_SECONDS,
        });
        const place = parseGeocoding(json);
        if (!place)
            throw new PlaceNotFoundError(city);
        return place;
    }
}
