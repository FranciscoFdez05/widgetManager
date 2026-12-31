/**
 * Copia de los ajustes de la extension en texto de GVariant, para los
 * perfiles y para exportar o importar toda la configuracion. Solo depende de
 * GLib: lo usan la shell y las preferencias.
 */

import GLib from 'gi://GLib';

import {_} from '../core/i18n.js';
import {disableCommands} from '../core/importSafety.js';
import {parseLayout, serializeLayout} from '../core/layoutModel.js';
import {LAYOUT_KEY} from '../core/layoutStore.js';
import {parseProfiles, serializeProfiles} from '../core/profiles.js';

const BACKUP_FORMAT = 'widget-manager-config';
const PROFILES_KEY = 'profiles';
/** Estado interno: no es configuracion y no debe viajar en una copia. */
const STATE_KEYS = new Set([
    'edit-mode', 'grid-columns', 'grid-rows', 'active-monitor-index', 'active-profile', 'applied-rule',
]);
/** Claves que un perfil no guarda: su propio contenedor y los atajos. */
const NON_PROFILE_KEYS = new Set([LAYOUT_KEY, PROFILES_KEY, 'profile-rules', 'toggle-edit-mode', 'appmenu-toggle']);

/** Error de dominio para copias que no se pueden importar. */
export class BackupError extends Error {
    /**
     * @param {string} message
     */
    constructor(message) {
        super(message);
        this.name = 'BackupError';
    }
}

/**
 * @param {Gio.Settings} settings
 * @param {(key: string) => boolean} isIncluded
 * @returns {Record<string, string>}
 */
function readValues(settings, isIncluded) {
    return Object.fromEntries(settings.settings_schema.list_keys()
        .filter(key => !STATE_KEYS.has(key) && isIncluded(key))
        .sort()
        .map(key => [key, settings.get_value(key).print(true)]));
}

/**
 * Escribe los valores que existan en el esquema, sean de su tipo y esten en
 * rango; los demas se ignoran, porque la copia puede ser de otra version.
 *
 * @param {Gio.Settings} settings
 * @param {Record<string, string>} values
 * @param {(key: string) => boolean} isIncluded
 * @returns {number} Valores descartados.
 */
function writeValues(settings, values, isIncluded) {
    const schema = settings.settings_schema;
    let skipped = 0;
    for (const [key, text] of Object.entries(values)) {
        if (STATE_KEYS.has(key) || !isIncluded(key))
            continue;
        try {
            const schemaKey = schema.has_key(key) ? schema.get_key(key) : null;
            const value = schemaKey && GLib.Variant.parse(schemaKey.get_value_type(), text, null, null);
            if (!value || !schemaKey.range_check(value)) {
                skipped++;
                continue;
            }
            if (!settings.get_value(key).equal(value))
                settings.set_value(key, value);
        } catch (error) {
            console.warn(`[widget-manager] Valor no valido para ${key}: ${error.message}`);
            skipped++;
        }
    }
    return skipped;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Record<string, string>} Apariencia, barra, menu y dock.
 */
export function readProfileSettings(settings) {
    return readValues(settings, key => !NON_PROFILE_KEYS.has(key));
}

/**
 * Carga un perfil: primero sus ajustes, si los guardo, y despues la disposicion.
 *
 * @param {Gio.Settings} settings
 * @param {import('../core/layoutStore.js').LayoutStore} store
 * @param {string} name
 * @param {object} profile
 */
export function applyProfile(settings, store, name, profile) {
    if (profile.settings)
        writeValues(settings, profile.settings, key => !NON_PROFILE_KEYS.has(key));
    store.save(profile);
    settings.set_string('active-profile', name);
}

/**
 * @param {Gio.Settings} settings
 * @returns {string} Toda la configuracion en JSON.
 */
export function exportConfig(settings) {
    return JSON.stringify({format: BACKUP_FORMAT, version: 1, settings: readValues(settings, () => true)}, null, 2);
}

/**
 * Importa una copia completa. Los widgets que ejecutan comandos entran
 * apagados, tambien los de los perfiles.
 *
 * @param {Gio.Settings} settings
 * @param {string} json
 * @returns {{skipped: number, disabled: number}}
 * @throws {BackupError} Si no es una copia de esta extension.
 */
export function importConfig(settings, json) {
    let backup;
    try {
        backup = JSON.parse(json);
    } catch {
        throw new BackupError(_('El fichero no es JSON valido'));
    }
    if (backup?.format !== BACKUP_FORMAT || !backup.settings || typeof backup.settings !== 'object')
        throw new BackupError(_('El fichero no es una copia de la configuracion de Widget Manager'));

    const values = Object.fromEntries(Object.entries(backup.settings).filter(([, value]) => typeof value === 'string'));
    const parseText = key => GLib.Variant.parse(new GLib.VariantType('s'), values[key], null, null).unpack();
    const toText = value => GLib.Variant.new_string(value).print(true);
    let disabled = 0;
    const clean = layout => {
        const result = disableCommands(layout);
        disabled += result.disabled;
        return result.layout;
    };
    // Se valida todo antes de escribir: una copia rota no debe dejar la
    // configuracion a medias.
    try {
        if (values[LAYOUT_KEY])
            values[LAYOUT_KEY] = toText(serializeLayout(clean(parseLayout(parseText(LAYOUT_KEY)))));
        if (values[PROFILES_KEY]) {
            const profiles = Object.entries(parseProfiles(parseText(PROFILES_KEY)))
                .map(([name, profile]) => [name, clean(profile)]);
            values[PROFILES_KEY] = toText(serializeProfiles(Object.fromEntries(profiles)));
        }
    } catch (error) {
        throw new BackupError(_`La copia esta danada: ${error.message}`);
    }
    return {skipped: writeValues(settings, values, () => true), disabled};
}
