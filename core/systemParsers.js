/**
 * Interpretacion de /proc para el monitor del sistema. Modulo puro: la
 * lectura de ficheros la hace el widget y aqui solo se procesa el texto.
 */

/**
 * @typedef {object} CpuTimes
 * @property {number} idle - Tiempo inactivo acumulado (idle + iowait).
 * @property {number} total - Tiempo total acumulado.
 */

/**
 * Extrae los contadores agregados de CPU de /proc/stat.
 *
 * @param {string} text - Contenido de /proc/stat.
 * @returns {CpuTimes}
 * @throws {Error} Si no aparece la linea `cpu`.
 */
export function parseCpuTimes(text) {
    const line = text.split('\n').find(candidate => candidate.startsWith('cpu '));
    if (!line)
        throw new Error('No se encuentra la linea "cpu" en /proc/stat');

    const values = line.trim().split(/\s+/).slice(1).map(Number);
    // Campos: user nice system idle iowait irq softirq steal guest guest_nice.
    // guest y guest_nice ya estan incluidos en user y nice, no se suman.
    const counted = values.slice(0, 8);
    const idle = (values[3] ?? 0) + (values[4] ?? 0);
    const total = counted.reduce((sum, value) => sum + value, 0);
    return {idle, total};
}

/**
 * Uso de CPU entre dos lecturas.
 *
 * @param {CpuTimes} previous
 * @param {CpuTimes} current
 * @returns {number} Fraccion 0..1; 0 si no ha pasado tiempo.
 */
export function cpuUsage(previous, current) {
    const totalDelta = current.total - previous.total;
    if (totalDelta <= 0)
        return 0;
    const busy = totalDelta - (current.idle - previous.idle);
    return Math.min(Math.max(busy / totalDelta, 0), 1);
}

/**
 * @typedef {object} MemoryInfo
 * @property {number} totalKb
 * @property {number} availableKb
 * @property {number} usedFraction - 0..1.
 */

/**
 * @param {string} text - Contenido de /proc/meminfo.
 * @returns {MemoryInfo}
 * @throws {Error} Si faltan MemTotal o MemAvailable.
 */
export function parseMeminfo(text) {
    const fields = new Map();
    for (const line of text.split('\n')) {
        const match = /^(\w+):\s+(\d+)/.exec(line);
        if (match)
            fields.set(match[1], Number(match[2]));
    }
    const totalKb = fields.get('MemTotal');
    const availableKb = fields.get('MemAvailable');
    if (!totalKb || availableKb === undefined)
        throw new Error('Faltan MemTotal o MemAvailable en /proc/meminfo');
    return {totalKb, availableKb, usedFraction: 1 - availableKb / totalKb};
}

/**
 * Tamano legible en unidades binarias.
 *
 * @param {number} bytes
 * @returns {string} Por ejemplo `3.2 GiB`.
 */
export function formatBytes(bytes) {
    const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
    let value = Math.max(bytes, 0);
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex++;
    }
    const decimals = unitIndex === 0 || value >= 100 ? 0 : 1;
    return `${value.toFixed(decimals)} ${units[unitIndex]}`;
}
