/**
 * Comparacion de versiones `MAYOR.MENOR.PARCHE` para saber si hay una
 * version nueva publicada. Modulo puro.
 */

const VERSION_PATTERN = /^\d+(\.\d+){0,2}$/;

/** Error de dominio para versiones con formato no valido. */
export class VersionError extends Error {
    /**
     * @param {string} message
     */
    constructor(message) {
        super(message);
        this.name = 'VersionError';
    }
}

/**
 * @param {string} version - Por ejemplo `0.2.0`; admite una `v` inicial.
 * @returns {Array<number>} Tres componentes; los que faltan valen 0.
 * @throws {VersionError} Si el formato no es numerico.
 */
export function parseVersion(version) {
    const clean = String(version ?? '').trim().replace(/^v/i, '');
    if (!VERSION_PATTERN.test(clean))
        throw new VersionError(`Version no valida: "${version}"`);
    const parts = clean.split('.').map(Number);
    while (parts.length < 3)
        parts.push(0);
    return parts;
}

/**
 * @param {string} a
 * @param {string} b
 * @returns {number} -1 si a < b, 0 si son iguales y 1 si a > b.
 * @throws {VersionError} Si alguna no es valida.
 *
 * @example
 * compareVersions('0.1.0', '0.2.0'); // -1
 */
export function compareVersions(a, b) {
    const left = parseVersion(a);
    const right = parseVersion(b);
    for (let index = 0; index < left.length; index++) {
        if (left[index] !== right[index])
            return left[index] < right[index] ? -1 : 1;
    }
    return 0;
}

/**
 * @param {string} metadataJson - Contenido de un metadata.json.
 * @returns {string} Su `version-name`.
 * @throws {VersionError} Si no es JSON o no trae una version valida.
 */
export function versionFromMetadata(metadataJson) {
    let metadata;
    try {
        metadata = JSON.parse(metadataJson);
    } catch {
        throw new VersionError('metadata.json no es JSON valido');
    }
    const version = metadata?.['version-name'];
    parseVersion(version);
    return version;
}
