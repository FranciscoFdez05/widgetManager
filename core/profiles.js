/**
 * Perfiles de disposicion guardados con nombre. Modulo puro.
 *
 * Se guardan como JSON `{nombre: disposicion}` en la clave `profiles`. Una
 * disposicion puede llevar ademas `settings`, con los ajustes de apariencia,
 * barra, menu y dock en formato de texto de GVariant.
 */

import {_} from './i18n.js';
import {LayoutError, parseLayout, serializeLayout} from './layoutModel.js';

export const MAX_PROFILE_NAME = 40;
export const MAX_PROFILES = 30;

/** Error de dominio para operaciones de perfiles no validas. */
export class ProfileError extends Error {
    /**
     * @param {string} message
     */
    constructor(message) {
        super(message);
        this.name = 'ProfileError';
    }
}

/**
 * @param {string} json
 * @returns {Record<string, import('./layoutModel.js').Layout>} Perfiles validos;
 *   los corruptos se descartan.
 */
export function parseProfiles(json) {
    let raw;
    try {
        raw = JSON.parse(json || '{}');
    } catch {
        return {};
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        return {};

    const profiles = {};
    for (const [name, layout] of Object.entries(raw)) {
        try {
            profiles[name] = withSettings(parseLayout(JSON.stringify(layout)), layout?.settings);
        } catch (error) {
            if (!(error instanceof LayoutError))
                throw error;
        }
    }
    return profiles;
}

/**
 * @param {Record<string, import('./layoutModel.js').Layout>} profiles
 * @returns {string}
 */
export function serializeProfiles(profiles) {
    const plain = {};
    for (const [name, layout] of Object.entries(profiles))
        plain[name] = withSettings(JSON.parse(serializeLayout(layout)), layout.settings);
    return JSON.stringify(plain);
}

/**
 * @param {import('./layoutModel.js').Layout} layout
 * @param {unknown} settings - Mapa clave -> valor en texto; lo demas se descarta.
 * @returns {import('./layoutModel.js').Layout & {settings?: Record<string, string>}}
 */
function withSettings(layout, settings) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings))
        return layout;
    const valid = Object.entries(settings).filter(([, value]) => typeof value === 'string');
    return {...layout, settings: Object.fromEntries(valid)};
}

/**
 * @param {string} name
 * @returns {string} Nombre limpio.
 * @throws {ProfileError} Si esta vacio o es demasiado largo.
 */
export function normalizeProfileName(name) {
    const clean = (name ?? '').replace(/\s+/g, ' ').trim();
    if (!clean)
        throw new ProfileError(_('El perfil necesita un nombre'));
    if (clean.length > MAX_PROFILE_NAME)
        throw new ProfileError(_`El nombre no puede pasar de ${MAX_PROFILE_NAME} caracteres`);
    return clean;
}

/**
 * Guarda o sobrescribe un perfil.
 *
 * @param {Record<string, object>} profiles
 * @param {string} name
 * @param {import('./layoutModel.js').Layout} layout
 * @returns {Record<string, object>}
 * @throws {ProfileError} Si el nombre no es valido o se supera el maximo.
 */
export function saveProfile(profiles, name, layout) {
    const clean = normalizeProfileName(name);
    if (!(clean in profiles) && Object.keys(profiles).length >= MAX_PROFILES)
        throw new ProfileError(_`Como maximo ${MAX_PROFILES} perfiles`);
    return {...profiles, [clean]: layout};
}

/**
 * @param {Record<string, object>} profiles
 * @param {string} name
 * @returns {Record<string, object>}
 */
export function deleteProfile(profiles, name) {
    const {[name]: _removed, ...rest} = profiles;
    return rest;
}

/**
 * @param {Record<string, object>} profiles
 * @returns {Array<string>} Nombres en orden alfabetico.
 */
export function profileNames(profiles) {
    return Object.keys(profiles).sort((a, b) => a.localeCompare(b));
}
