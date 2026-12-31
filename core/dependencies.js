/**
 * Dependencias recomendadas de la extension y como instalarlas. Modulo puro:
 * la deteccion real (apps, dock, GSettings) la hace prefs/dependenciesGroup.js.
 *
 * Los paquetes coinciden con RECOMMENDED_PACKAGES de scripts/install.sh;
 * aqui faltan libglib2.0-bin y gnome-shell-extension-prefs porque, si se
 * esta viendo la ventana de preferencias, ya estan instalados.
 */

import {_} from './i18n.js';

/** Estado de una dependencia en el sistema. */
export const DependencyState = Object.freeze({
    OK: 'ok',
    MISSING: 'missing',
    /** Instalada pero desactivada (solo el dock). */
    DISABLED: 'disabled',
});

// Copia de DEFAULT_APPS en shell/launcher.js: ese modulo importa Main y
// Shell, que no existen en el proceso de preferencias. Si cambia uno, hay
// que cambiar el otro.
export const WEATHER_DESKTOP_IDS = Object.freeze(['org.gnome.Weather.desktop', 'gnome-weather.desktop']);
export const CALENDAR_DESKTOP_IDS = Object.freeze([
    'org.gnome.Calendar.desktop',
    'gnome-calendar.desktop',
    'org.gnome.Evolution.desktop',
]);

/**
 * @typedef {object} Dependency
 * @property {string} id
 * @property {string} title
 * @property {string} purpose - Que deja de funcionar si falta.
 * @property {string | null} packageName - Paquete apt; null si no se instala (configuracion).
 */

/** @type {ReadonlyArray<Dependency>} */
export const DEPENDENCIES = Object.freeze([
    {
        id: 'dock',
        title: 'Ubuntu Dock',
        purpose: 'Pagina Dock, dock flotante e indicadores junto al dock',
        packageName: 'gnome-shell-extension-ubuntu-dock',
    },
    {
        id: 'weatherApp',
        title: 'GNOME Tiempo',
        purpose: 'Se abre al pulsar el widget del tiempo',
        packageName: 'gnome-weather',
    },
    {
        id: 'weatherLocation',
        title: 'Ubicacion en GNOME Tiempo',
        purpose: 'Ubicacion del indicador del tiempo; sin ella se usa la zona horaria',
        packageName: null,
    },
    {
        id: 'calendarApp',
        title: 'GNOME Calendario',
        purpose: 'Se abre al pulsar el widget de calendario',
        packageName: 'gnome-calendar',
    },
    {
        id: 'git',
        title: 'git',
        purpose: 'Boton Actualizar de esta pagina',
        packageName: 'git',
    },
].map(dependency => Object.freeze(dependency)));

/** Codigos de salida de pkexec cuando no se obtiene la autorizacion. */
const PKEXEC_DISMISSED = 126;
const PKEXEC_NOT_AUTHORIZED = 127;

// Nombres validos de paquete Debian (policy 5.6.1). Se comprueba aunque la
// lista sea fija para que nunca llegue a apt algo que parezca una opcion.
const DEBIAN_PACKAGE_NAME = /^[a-z0-9][a-z0-9+.-]+$/;

/** Error de dominio para listas de paquetes que no se pueden instalar. */
export class DependencyError extends Error {
    /**
     * @param {string} message
     */
    constructor(message) {
        super(message);
        this.name = 'DependencyError';
    }
}

/**
 * Paquetes que hay que instalar para cubrir lo que falta. Una dependencia
 * desactivada no cuenta: ya esta instalada y se arregla activandola.
 *
 * @param {ReadonlyArray<Dependency>} dependencies
 * @param {Map<string, string>} states - Estado por id de dependencia.
 * @returns {Array<string>} Paquetes sin repetir, en el orden del catalogo.
 */
export function packagesToInstall(dependencies, states) {
    const packages = dependencies
        .filter(({id, packageName}) => packageName && states.get(id) === DependencyState.MISSING)
        .map(({packageName}) => packageName);
    return [...new Set(packages)];
}

/**
 * Orden para instalar con apt pidiendo la contrasena con polkit. La ventana
 * de preferencias no tiene terminal: sudo no podria preguntar, y apt y
 * debconf deben ir en modo no interactivo para no quedarse esperando.
 *
 * @param {Array<string>} packages
 * @returns {Array<string>} argv listo para Gio.Subprocess.
 * @throws {DependencyError} Si no hay paquetes o alguno tiene un nombre invalido.
 *
 * @example
 * buildInstallCommand(['git']);
 * // ['pkexec', 'env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'install', '-y', '--', 'git']
 */
export function buildInstallCommand(packages) {
    if (packages.length === 0)
        throw new DependencyError(_('No hay paquetes que instalar'));
    const invalid = packages.find(name => typeof name !== 'string' || !DEBIAN_PACKAGE_NAME.test(name));
    if (invalid !== undefined)
        throw new DependencyError(_`Nombre de paquete no valido: ${invalid}`);
    return ['pkexec', 'env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'install', '-y', '--', ...packages];
}

/**
 * Mensaje corto para el usuario cuando la instalacion no termina bien.
 *
 * @param {number} exitStatus - Codigo de salida de pkexec.
 * @param {string} output - Salida combinada de pkexec y apt.
 * @returns {string}
 */
export function describeInstallFailure(exitStatus, output) {
    if (exitStatus === PKEXEC_DISMISSED)
        return _('Se cancelo la autorizacion');
    if (exitStatus === PKEXEC_NOT_AUTHORIZED)
        return _('No se obtuvo permiso de administrador');
    const lines = (output ?? '').split('\n').map(line => line.trim()).filter(Boolean);
    // apt escribe la causa en la ultima linea que empieza por "E:".
    const aptError = lines.filter(line => line.startsWith('E:')).pop();
    return aptError ?? lines.pop() ?? _`apt-get termino con el codigo ${exitStatus}`;
}
