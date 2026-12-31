/**
 * Grupo "Actualizaciones" de la pagina General: muestra la version
 * instalada, consulta la publicada en GitHub y actualiza ejecutando
 * `scripts/install.sh update` en el clon desde el que se instalo.
 *
 * La extension instalada es una copia y no sabe donde esta el clon:
 * install.sh deja su ruta en el fichero `repo-path` de la copia instalada.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../core/i18n.js';
import {compareVersions, VersionError, versionFromMetadata} from '../core/versionCompare.js';
import {HttpClient, HttpError} from '../shell/httpClient.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

export const REPO_URL = 'https://github.com/FranciscoFdez05/widgetManager.git';
const REMOTE_METADATA_URL = 'https://raw.githubusercontent.com/FranciscoFdez05/widgetManager/main/metadata.json';
const REPO_PATH_FILE = 'repo-path';
// git pull puede tardar con una conexion lenta, pero no debe colgar la ventana.
const UPDATE_TIMEOUT_SECONDS = 180;
const decoder = new TextDecoder();

/**
 * @param {string} extensionPath - Carpeta de la extension instalada.
 * @returns {string | null} Ruta del clon si existe y contiene install.sh.
 */
export function readRepoPath(extensionPath) {
    const file = Gio.File.new_for_path(GLib.build_filenamev([extensionPath, REPO_PATH_FILE]));
    let contents;
    try {
        [, contents] = file.load_contents(null);
    } catch (error) {
        if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
            console.warn(`[widget-manager] No se pudo leer ${REPO_PATH_FILE}: ${error.message}`);
        return null;
    }
    const repoPath = decoder.decode(contents).trim();
    const script = GLib.build_filenamev([repoPath, 'scripts', 'install.sh']);
    return repoPath && GLib.file_test(script, GLib.FileTest.IS_REGULAR) ? repoPath : null;
}

export class UpdateGroup {
    /**
     * @param {object} params
     * @param {Adw.PreferencesWindow} params.window - Destino de los avisos.
     * @param {string} params.extensionPath
     * @param {string} params.installedVersion - `version-name` del metadata instalado.
     * @param {HttpClient} [params.httpClient] - Inyectable para pruebas.
     */
    constructor({window, extensionPath, installedVersion, httpClient = new HttpClient()}) {
        this._window = window;
        this._installedVersion = installedVersion;
        this._http = httpClient;
        this._repoPath = readRepoPath(extensionPath);

        this.group = new Adw.PreferencesGroup({
            title: _('Actualizaciones'),
            description: _('Descarga la ultima version de GitHub y la reinstala. Despues hay que cerrar sesion.'),
        });
        this.group.add(this._buildVersionRow());
        this.group.add(this._buildUpdateRow());
        this.group.connect('destroy', () => this._http.destroy());
    }

    /**
     * @param {string} message
     */
    _toast(message) {
        this._window.add_toast(new Adw.Toast({title: message, timeout: 4}));
    }

    /** @returns {Adw.ActionRow} */
    _buildVersionRow() {
        this._versionRow = new Adw.ActionRow({
            title: _('Version instalada'),
            subtitle: this._installedVersion || 'desconocida',
        });
        this._checkButton = new Gtk.Button({label: _('Buscar actualizaciones'), valign: Gtk.Align.CENTER});
        this._checkButton.connect('clicked', () => this._checkForUpdates().catch(logUnexpected));
        this._versionRow.add_suffix(this._checkButton);
        return this._versionRow;
    }

    /** @returns {Adw.ActionRow} */
    _buildUpdateRow() {
        this._updateRow = new Adw.ActionRow({
            use_markup: false,
            title: _('Actualizar desde GitHub'),
            subtitle: this._repoPath
                ? _`Clon en ${this._repoPath}`
                : _`No se encuentra el clon del repositorio. Clonalo con "git clone ${REPO_URL}" e instala con "bash scripts/install.sh".`,
        });
        this._updateButton = new Gtk.Button({
            label: _('Actualizar'),
            valign: Gtk.Align.CENTER,
            sensitive: this._repoPath !== null,
            css_classes: ['suggested-action'],
        });
        this._updateButton.connect('clicked', () => this._runUpdate().catch(logUnexpected));
        this._updateRow.add_suffix(this._updateButton);
        return this._updateRow;
    }

    async _checkForUpdates() {
        this._checkButton.sensitive = false;
        try {
            const remoteVersion = versionFromMetadata(await this._http.getText(REMOTE_METADATA_URL));
            if (compareVersions(this._installedVersion, remoteVersion) < 0) {
                this._versionRow.subtitle = _`${this._installedVersion} (disponible ${remoteVersion})`;
                this._toast(_`Hay una version nueva: ${remoteVersion}`);
            } else {
                this._versionRow.subtitle = _`${this._installedVersion} (es la ultima)`;
                this._toast(_('Ya tienes la ultima version'));
            }
        } catch (error) {
            if (!(error instanceof HttpError || error instanceof VersionError || error instanceof GLib.Error))
                throw error;
            this._toast(_`No se pudo comprobar: ${error.message}`);
        } finally {
            this._checkButton.sensitive = true;
        }
    }

    async _runUpdate() {
        this._updateButton.sensitive = false;
        this._updateButton.label = _('Actualizando...');
        try {
            const {success, output} = await runInstallScript(this._repoPath);
            const lastLine = output.trim().split('\n').pop() ?? '';
            this._updateRow.subtitle = lastLine || this._updateRow.subtitle;
            // El script dice si ya estaba al dia o si hay que cerrar sesion.
            if (success)
                this._toast(lastLine || _('Actualizacion terminada'));
            else
                this._toast(_('La actualizacion fallo; el motivo aparece en la fila'));
        } catch (error) {
            if (!(error instanceof GLib.Error))
                throw error;
            this._toast(_`No se pudo ejecutar la actualizacion: ${error.message}`);
        } finally {
            this._updateButton.label = _('Actualizar');
            this._updateButton.sensitive = true;
        }
    }
}

/**
 * Ejecuta `bash <clon>/scripts/install.sh update` sin pasar por una shell
 * intermedia y con un limite de tiempo.
 *
 * @param {string} repoPath
 * @returns {Promise<{success: boolean, output: string}>} Salida combinada.
 * @throws {GLib.Error} Si no se puede lanzar el proceso.
 */
async function runInstallScript(repoPath) {
    const script = GLib.build_filenamev([repoPath, 'scripts', 'install.sh']);
    const launcher = new Gio.SubprocessLauncher({
        flags: Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_MERGE,
    });
    launcher.set_cwd(repoPath);
    // Sin terminal: git no debe quedarse esperando credenciales.
    launcher.setenv('GIT_TERMINAL_PROMPT', '0', true);
    const subprocess = launcher.spawnv(['bash', script, 'update']);

    let timedOut = false;
    const timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, UPDATE_TIMEOUT_SECONDS, () => {
        timedOut = true;
        subprocess.force_exit();
        return GLib.SOURCE_REMOVE;
    });
    try {
        const [stdout] = await subprocess.communicate_utf8_async(null, null);
        const output = timedOut ? _`Tiempo agotado (${UPDATE_TIMEOUT_SECONDS} s)` : stdout ?? '';
        return {success: !timedOut && subprocess.get_successful(), output};
    } finally {
        if (!timedOut)
            GLib.source_remove(timeoutId);
    }
}

/**
 * @param {Error} error
 */
function logUnexpected(error) {
    console.error(`[widget-manager] Error inesperado en actualizaciones: ${error.message}`);
}
