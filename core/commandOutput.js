/**
 * Preparacion del comando del widget "Script" y de su salida. Modulo puro.
 */

export const MAX_OUTPUT_BYTES = 16384;
export const COMMAND_TIMEOUT_SECONDS = 15;

// `timeout` termina el grupo de procesos completo, no solo la shell, y
// `head` corta los comandos que escriben sin parar antes de que su salida
// llene la memoria de GNOME Shell.
const WRAPPER = `timeout -k 2 ${COMMAND_TIMEOUT_SECONDS} /bin/sh -c "$1" 2>&1 | head -c ${MAX_OUTPUT_BYTES}`;

/**
 * @param {string} command
 * @returns {Array<string>} Argumentos para Gio.Subprocess. El comando viaja
 *   como parametro, sin interpolarlo en el texto del envoltorio.
 */
export function buildCommandArgv(command) {
    return ['/bin/sh', '-c', WRAPPER, 'widget-manager', command];
}

/**
 * @param {string} output
 * @param {number} maxLines
 * @returns {string} Sin codigos de color de terminal ni lineas de mas.
 */
export function cleanOutput(output, maxLines) {
    return String(output ?? '')
        // eslint-disable-next-line no-control-regex
        .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
        .trimEnd()
        .split('\n')
        .slice(0, maxLines)
        .join('\n');
}
