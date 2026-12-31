/**
 * Ubicacion del sistema para el tiempo cuando el usuario no indica ciudad.
 *
 * Orden: la primera ubicacion guardada en GNOME Tiempo o en el tiempo de la
 * shell (las mismas que muestra el menu de fecha) y, si no hay ninguna, la
 * ciudad de la zona horaria del sistema, que siempre esta configurada.
 * No se usa GeoClue: depende de que los servicios de ubicacion esten
 * activados y de una autorizacion que una extension no puede gestionar.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_} from '../core/i18n.js';
import {cityFromTimezone, parseGWeatherLocations} from '../core/dockInfoModel.js';

/** Esquemas que guardan ubicaciones de libgweather, por orden de preferencia. */
const WEATHER_SCHEMAS = ['org.gnome.shell.weather', 'org.gnome.Weather'];

/** Error de dominio cuando no hay forma de saber la ubicacion del sistema. */
export class SystemLocationUnavailableError extends Error {
    constructor() {
        super(_('No hay ubicacion del sistema: indica una ciudad'));
        this.name = 'SystemLocationUnavailableError';
    }
}

/**
 * @param {import('./geocoder.js').Geocoder} geocoder
 * @param {Gio.Cancellable | null} [cancellable]
 * @returns {Promise<import('../core/weatherModel.js').Place>}
 * @throws {SystemLocationUnavailableError} Si no hay ubicacion guardada ni zona horaria con ciudad.
 * @throws {import('./geocoder.js').PlaceNotFoundError} Si la ciudad de la zona horaria no se encuentra.
 */
export async function resolveSystemPlace(geocoder, cancellable = null) {
    const saved = readSavedWeatherPlace();
    if (saved)
        return saved;
    const city = cityFromTimezone(GLib.TimeZone.new_local().get_identifier());
    if (!city)
        throw new SystemLocationUnavailableError();
    return geocoder.resolve(city, cancellable);
}

/**
 * @returns {import('../core/weatherModel.js').Place | null}
 */
export function readSavedWeatherPlace() {
    const source = Gio.SettingsSchemaSource.get_default();
    for (const schemaId of WEATHER_SCHEMAS) {
        const schema = source?.lookup(schemaId, true);
        if (!schema?.has_key('locations'))
            continue;
        try {
            const settings = new Gio.Settings({settings_schema: schema});
            const place = parseGWeatherLocations(settings.get_value('locations').recursiveUnpack());
            if (place)
                return place;
        } catch (error) {
            console.warn(`[widget-manager] No se pudo leer la ubicacion de ${schemaId}: ${error.message}`);
        }
    }
    return null;
}
