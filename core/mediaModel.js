/**
 * Logica del widget multimedia independiente de D-Bus. Modulo puro.
 */

export const MPRIS_PREFIX = 'org.mpris.MediaPlayer2.';

/**
 * @typedef {object} TrackInfo
 * @property {string} title
 * @property {string} artist
 * @property {string} album
 * @property {string} artUrl
 * @property {number} lengthUs - Duracion en microsegundos (0 si se desconoce).
 */

/**
 * Normaliza el diccionario `Metadata` de MPRIS ya desempaquetado.
 *
 * @param {object | null | undefined} metadata
 * @returns {TrackInfo}
 */
export function parseMetadata(metadata) {
    const data = metadata ?? {};
    const artists = Array.isArray(data['xesam:artist']) ? data['xesam:artist'] : [data['xesam:artist']];
    return {
        title: stringOr(data['xesam:title'], ''),
        artist: artists.filter(item => typeof item === 'string' && item).join(', '),
        album: stringOr(data['xesam:album'], ''),
        artUrl: stringOr(data['mpris:artUrl'], ''),
        lengthUs: Math.max(0, Number(data['mpris:length']) || 0),
    };
}

/**
 * @param {unknown} value
 * @param {string} fallback
 * @returns {string}
 */
function stringOr(value, fallback) {
    return typeof value === 'string' ? value : fallback;
}

/**
 * Elige el reproductor a mostrar: gana el que esta sonando, luego el
 * pausado; a igualdad de estado, el que aparece antes en la lista de
 * preferidos y, despues, el que se detecto antes.
 *
 * @param {Array<{busName: string, status: string}>} players
 * @param {string} preferred - Nombres separados por comas (por ejemplo `spotify, firefox`).
 * @returns {string | null} Nombre de bus del reproductor o null.
 */
export function choosePlayer(players, preferred = '') {
    if (players.length === 0)
        return null;
    const wanted = preferred.split(',').map(name => name.trim().toLowerCase()).filter(Boolean);
    const statusRank = {Playing: 0, Paused: 1};

    const scored = players.map((player, index) => {
        const name = player.busName.slice(MPRIS_PREFIX.length).toLowerCase();
        const preferredIndex = wanted.findIndex(candidate => name.includes(candidate));
        return {
            busName: player.busName,
            preferredRank: preferredIndex >= 0 ? preferredIndex : wanted.length,
            statusRank: statusRank[player.status] ?? 2,
            index,
        };
    });
    scored.sort((a, b) => a.statusRank - b.statusRank || a.preferredRank - b.preferredRank || a.index - b.index);
    return scored[0].busName;
}

/**
 * @param {number} microseconds
 * @returns {string} `m:ss` o `h:mm:ss`.
 */
export function formatTrackTime(microseconds) {
    const totalSeconds = Math.max(0, Math.floor(microseconds / 1e6));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`;
}
