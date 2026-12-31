/**
 * Lecturas de /sys y /proc para el monitor del sistema. Son ficheros
 * virtuales de unos pocos bytes, asi que se leen de forma sincrona.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const HWMON_DIR = '/sys/class/hwmon';
const DRM_DIR = '/sys/class/drm';
/** Controladores que miden la CPU, por orden de preferencia. */
const CPU_SENSORS = ['coretemp', 'k10temp', 'zenpower', 'cpu_thermal', 'acpitz'];
const decoder = new TextDecoder();

/**
 * @param {string} path
 * @returns {string}
 * @throws {GLib.Error} Si no se puede leer.
 */
export function readTextFile(path) {
    const [, contents] = GLib.file_get_contents(path);
    return decoder.decode(contents);
}

/**
 * @param {string} dir
 * @returns {Array<string>} Rutas; vacio si la carpeta no existe.
 */
function listPaths(dir) {
    const paths = [];
    try {
        const enumerator = Gio.File.new_for_path(dir)
            .enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
        for (let info = enumerator.next_file(null); info; info = enumerator.next_file(null))
            paths.push(GLib.build_filenamev([dir, info.get_name()]));
        enumerator.close(null);
    } catch {
        // Sin esa carpeta (maquina virtual, contenedor) no hay sensores.
    }
    return paths.sort();
}

/** @returns {string | null} Fichero con la temperatura de la CPU en milesimas de grado. */
export function findCpuTemperature() {
    const found = new Map();
    for (const dir of listPaths(HWMON_DIR)) {
        const input = `${dir}/temp1_input`;
        try {
            const name = readTextFile(`${dir}/name`).trim();
            if (!found.has(name) && GLib.file_test(input, GLib.FileTest.EXISTS))
                found.set(name, input);
        } catch {
            // Sensor sin nombre: no se sabe que mide.
        }
    }
    const name = CPU_SENSORS.find(candidate => found.has(candidate));
    return name ? found.get(name) : null;
}

/** @returns {string | null} Fichero con el uso de la GPU en porcentaje (controlador amdgpu). */
export function findGpuUsage() {
    return listPaths(DRM_DIR)
        .map(dir => `${dir}/device/gpu_busy_percent`)
        .find(path => GLib.file_test(path, GLib.FileTest.EXISTS)) ?? null;
}
