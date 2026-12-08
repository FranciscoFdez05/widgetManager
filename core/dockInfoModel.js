/**
 * Modelo de la informacion junto al dock: dos "islas" con indicadores
 * (tiempo, rendimiento, bateria...) que ocupan el hueco que el Ubuntu Dock
 * reserva a los lados de su bloque. Modulo puro: ajustes, geometria y
 * formato, sin dependencias de GNOME Shell.
 */

import {formatBytes} from './systemParsers.js';
import {hexToRgba, normalizeHex} from './theme.js';

/** Indicadores disponibles, en el orden en que se muestran dentro de cada isla. */
export const DOCK_INFO_INDICATORS = Object.freeze([
    Object.freeze({id: 'weather', title: 'Tiempo'}),
    Object.freeze({id: 'cpu', title: 'CPU'}),
    Object.freeze({id: 'memory', title: 'Memoria RAM'}),
    Object.freeze({id: 'disk', title: 'Disco'}),
    Object.freeze({id: 'network', title: 'Red (bajada y subida)'}),
    Object.freeze({id: 'battery', title: 'Bateria'}),
    Object.freeze({id: 'clock', title: 'Fecha y hora'}),
]);

const INDICATOR_IDS = DOCK_INFO_INDICATORS.map(indicator => indicator.id);

/** Lados con isla y el valor que indica que un indicador no se muestra. */
export const DOCK_INFO_SIDES = Object.freeze(['left', 'right']);
export const HIDDEN_SIDE = 'hidden';

/** Separacion entre las islas, el bloque del dock y el borde de la pantalla. */
export const ZONE_GAP = 8;
/** Por debajo de este ancho la isla no cabe y no se muestra. */
export const MIN_ZONE_WIDTH = 48;
/** Franja minima que debe reservar el dock; menos indica que esta oculto o en otro borde. */
export const MIN_STRIP_HEIGHT = 16;

/**
 * @typedef {object} DockInfoOptions
 * @property {Array<string>} left - Indicadores de la isla izquierda, en orden canonico.
 * @property {Array<string>} right - Indicadores de la isla derecha; nunca repite los de la izquierda.
 * @property {string} city - Ciudad del tiempo; vacio = ubicacion del sistema.
 * @property {string} color - `#rrggbb` del fondo.
 * @property {number} opacity - 0..1.
 * @property {number} radius - Pixeles.
 */

/**
 * @param {object} settings - Gio.Settings o doble con get_strv/get_string/get_double/get_int.
 * @returns {DockInfoOptions}
 */
export function readDockInfoOptions(settings) {
    const sides = normalizeSides({
        left: settings.get_strv('dock-info-left'),
        right: settings.get_strv('dock-info-right'),
    });
    return {
        ...sides,
        city: settings.get_string('dock-info-weather-city').trim(),
        color: normalizeHex(settings.get_string('dock-info-color'), '#1e1e1e'),
        opacity: Math.min(Math.max(settings.get_double('dock-info-opacity'), 0), 1),
        radius: Math.max(Math.round(settings.get_int('dock-info-radius')), 0),
    };
}

/**
 * Quita valores desconocidos y repetidos y ordena cada lado. Si un
 * indicador aparece en los dos lados se queda solo en el izquierdo.
 *
 * @param {{left: Array<string>, right: Array<string>}} sides
 * @returns {{left: Array<string>, right: Array<string>}}
 */
export function normalizeSides({left, right}) {
    const leftSet = new Set(left);
    const rightSet = new Set(right);
    return {
        left: INDICATOR_IDS.filter(id => leftSet.has(id)),
        right: INDICATOR_IDS.filter(id => rightSet.has(id) && !leftSet.has(id)),
    };
}

/**
 * @param {{left: Array<string>, right: Array<string>}} sides
 * @param {string} id
 * @returns {'left' | 'right' | 'hidden'}
 */
export function indicatorSide(sides, id) {
    if (sides.left.includes(id))
        return 'left';
    return sides.right.includes(id) ? 'right' : HIDDEN_SIDE;
}

/**
 * Mueve un indicador a un lado o lo quita de los dos.
 *
 * @param {{left: Array<string>, right: Array<string>}} sides
 * @param {string} id - Valor de DOCK_INFO_INDICATORS.
 * @param {'left' | 'right' | 'hidden'} side
 * @returns {{left: Array<string>, right: Array<string>}} Listas nuevas en orden canonico.
 * @throws {RangeError} Si el indicador o el lado no existen.
 *
 * @example
 * setIndicatorSide({left: ['cpu'], right: []}, 'cpu', 'right'); // {left: [], right: ['cpu']}
 */
export function setIndicatorSide(sides, id, side) {
    if (!INDICATOR_IDS.includes(id))
        throw new RangeError(`Indicador desconocido: ${id}`);
    if (side !== HIDDEN_SIDE && !DOCK_INFO_SIDES.includes(side))
        throw new RangeError(`Lado desconocido: ${side}`);
    const without = list => list.filter(item => item !== id);
    const next = {left: without(sides.left), right: without(sides.right)};
    if (side !== HIDDEN_SIDE)
        next[side].push(id);
    return normalizeSides(next);
}

/**
 * CSS en linea del fondo de una isla.
 *
 * @param {DockInfoOptions} options
 * @returns {string}
 */
export function buildDockInfoStyle(options) {
    return `background-color: ${hexToRgba(options.color, options.opacity)}; ` +
        `border-radius: ${options.radius}px;`;
}

/**
 * @typedef {object} Rect
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * Calcula donde van las islas: en la franja inferior que reserva el dock
 * (borde del monitor menos el area de trabajo), a la misma altura que su
 * bloque y a cada lado de el.
 *
 * @param {object} params
 * @param {Rect} params.monitor - Monitor donde esta el dock.
 * @param {Rect} params.workArea - Area de trabajo de ese monitor.
 * @param {Rect | null} params.dash - Bloque del dock en coordenadas de pantalla.
 * @param {number} [params.gap]
 * @returns {{left: Rect | null, right: Rect | null} | null} Null si el dock no
 *     reserva una franja inferior (oculto, en otro borde o no instalado); un
 *     lado es null si no cabe.
 */
export function computeDockInfoZones({monitor, workArea, dash, gap = ZONE_GAP}) {
    if (!dash)
        return null;
    const bottomEdge = monitor.y + monitor.height;
    const stripTop = workArea.y + workArea.height;
    if (bottomEdge - stripTop < MIN_STRIP_HEIGHT)
        return null;
    // Un dock lateral tambien puede coincidir con otra franja inferior (por
    // ejemplo, un panel de otra extension): solo cuenta si el bloque esta en ella.
    if (dash.y + dash.height <= stripTop)
        return null;

    const y = Math.max(dash.y, stripTop);
    const height = Math.min(dash.y + dash.height, bottomEdge) - y;
    if (height <= 0)
        return null;

    const leftX = monitor.x + gap;
    const rightX = dash.x + dash.width + gap;
    const zone = (x, width) => (width >= MIN_ZONE_WIDTH ? {x, y, width, height} : null);
    return {
        left: zone(leftX, dash.x - gap - leftX),
        right: zone(rightX, monitor.x + monitor.width - gap - rightX),
    };
}

/**
 * @typedef {object} NetCounters
 * @property {number} rx - Bytes recibidos acumulados.
 * @property {number} tx - Bytes enviados acumulados.
 */

/**
 * Suma los contadores de todas las interfaces menos la de bucle local.
 *
 * @param {string} text - Contenido de /proc/net/dev.
 * @returns {NetCounters}
 */
export function parseNetDev(text) {
    let rx = 0;
    let tx = 0;
    for (const line of text.split('\n')) {
        const separator = line.indexOf(':');
        if (separator < 0)
            continue;
        const name = line.slice(0, separator).trim();
        if (!name || name === 'lo')
            continue;
        // Campos: 8 de recepcion (bytes el primero) y 8 de envio (bytes el noveno).
        const fields = line.slice(separator + 1).trim().split(/\s+/).map(Number);
        if (fields.length < 9 || !Number.isFinite(fields[0]) || !Number.isFinite(fields[8]))
            continue;
        rx += fields[0];
        tx += fields[8];
    }
    return {rx, tx};
}

/**
 * Velocidad entre dos lecturas. Si un contador baja (interfaz reiniciada o
 * desconectada) esa direccion cuenta como 0 en lugar de negativa.
 *
 * @param {NetCounters} previous
 * @param {NetCounters} current
 * @param {number} seconds - Tiempo entre lecturas.
 * @returns {{down: number, up: number}} Bytes por segundo.
 */
export function networkRate(previous, current, seconds) {
    if (!(seconds > 0))
        return {down: 0, up: 0};
    const rate = (before, after) => Math.max(after - before, 0) / seconds;
    return {down: rate(previous.rx, current.rx), up: rate(previous.tx, current.tx)};
}

/**
 * @param {number} bytesPerSecond
 * @returns {string} Por ejemplo `1.2 MiB/s`.
 */
export function formatRate(bytesPerSecond) {
    return `${formatBytes(bytesPerSecond)}/s`;
}

/**
 * @param {number} fraction - 0..1.
 * @returns {string} Por ejemplo `42 %`.
 */
export function formatPercent(fraction) {
    const value = Number.isFinite(fraction) ? fraction : 0;
    return `${Math.round(Math.min(Math.max(value, 0), 1) * 100)} %`;
}

/**
 * @param {number} value
 * @returns {string} Por ejemplo `21 °C`; `--` si no es un numero.
 */
export function formatTemperature(value) {
    return Number.isFinite(value) ? `${Math.round(value)} °C` : '--';
}

/**
 * @typedef {object} BatteryState
 * @property {number} percent - 0..100.
 * @property {boolean} charging - True si se carga o ya esta llena y enchufada.
 */

/**
 * @param {string} capacity - Contenido de `capacity` en /sys/class/power_supply/BAT*.
 * @param {string} status - Contenido de `status`.
 * @returns {BatteryState | null} Null si la capacidad no es un numero.
 */
export function parseBattery(capacity, status) {
    const percent = Number.parseInt(String(capacity).trim(), 10);
    if (!Number.isFinite(percent))
        return null;
    const state = String(status).trim().toLowerCase();
    return {
        percent: Math.min(Math.max(percent, 0), 100),
        charging: state === 'charging' || state === 'full',
    };
}

/**
 * Icono de bateria de Adwaita, que tiene niveles de 10 en 10.
 *
 * @param {BatteryState} battery
 * @returns {string}
 */
export function batteryIconName({percent, charging}) {
    const level = Math.min(Math.max(Math.round(percent / 10) * 10, 0), 100);
    return `battery-level-${level}${charging ? '-charging' : ''}-symbolic`;
}

/**
 * Ciudad de una zona horaria IANA, como ultimo recurso para la ubicacion
 * del sistema.
 *
 * @param {string | null} identifier - Por ejemplo `Europe/Madrid`.
 * @returns {string | null} Null si la zona no corresponde a una ciudad (`UTC`, `Etc/GMT+3`...).
 *
 * @example
 * cityFromTimezone('America/Argentina/Buenos_Aires'); // 'Buenos Aires'
 */
export function cityFromTimezone(identifier) {
    const parts = String(identifier ?? '').split('/');
    if (parts.length < 2 || parts[0] === 'Etc')
        return null;
    const city = parts[parts.length - 1].replace(/_/g, ' ').trim();
    return city || null;
}

/** Version del formato con que libgweather guarda las ubicaciones. */
const GWEATHER_FORMAT = 2;

/**
 * Primera ubicacion con coordenadas de las guardadas por GNOME Tiempo y el
 * tiempo de la shell (clave `locations` de `org.gnome.shell.weather`).
 *
 * Cada elemento es una variante `(uv)` con la version del formato y, en la
 * version 2, `(ssbm(dd)m(dd))`: nombre, codigo, si es ciudad, coordenadas y
 * coordenadas de la ciudad padre, en radianes.
 *
 * @param {Array<unknown>} locations - Valor de la clave ya desempaquetado con recursiveUnpack().
 * @returns {import('./weatherModel.js').Place | null}
 */
export function parseGWeatherLocations(locations) {
    for (const location of Array.isArray(locations) ? locations : []) {
        if (!Array.isArray(location) || location[0] !== GWEATHER_FORMAT || !Array.isArray(location[1]))
            continue;
        const [name, , , coordinates, parentCoordinates] = location[1];
        const point = validRadians(coordinates) ?? validRadians(parentCoordinates);
        if (point)
            return {name: String(name ?? ''), latitude: toDegrees(point[0]), longitude: toDegrees(point[1])};
    }
    return null;
}

/**
 * @param {unknown} value
 * @returns {[number, number] | null}
 */
function validRadians(value) {
    if (!Array.isArray(value) || value.length !== 2)
        return null;
    const [latitude, longitude] = value;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
        return null;
    if (Math.abs(latitude) > Math.PI / 2 || Math.abs(longitude) > Math.PI)
        return null;
    return [latitude, longitude];
}

/**
 * @param {number} radians
 * @returns {number}
 */
function toDegrees(radians) {
    return radians * 180 / Math.PI;
}
