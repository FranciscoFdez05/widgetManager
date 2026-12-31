/**
 * Grupo "Dependencias" de la pagina General: muestra si estan las
 * dependencias recomendadas y las instala con apt pidiendo la contrasena con
 * polkit (pkexec), el dialogo grafico de administrador de GNOME.
 *
 * Lo que no se instala con un paquete se arregla desde su fila: el dock
 * desactivado se activa por D-Bus y la ubicacion del tiempo se anade en la
 * propia aplicacion Tiempo.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../core/i18n.js';
import {
    buildInstallCommand,
    CALENDAR_DESKTOP_IDS,
    DEPENDENCIES,
    DependencyError,
    DependencyState,
    describeInstallFailure,
    packagesToInstall,
    WEATHER_DESKTOP_IDS,
} from '../core/dependencies.js';
import {readSavedWeatherPlace} from '../shell/systemLocation.js';
import {DockExtension} from './dockExtension.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async');

// apt descarga los paquetes: con una conexion lenta tarda, pero la ventana
// no debe quedarse esperando para siempre.
const INSTALL_TIMEOUT_SECONDS = 600;

const STATE_ICONS = Object.freeze({
    [DependencyState.OK]: 'emblem-ok-symbolic',
    [DependencyState.MISSING]: 'dialog-warning-symbolic',
    [DependencyState.DISABLED]: 'dialog-warning-symbolic',
});
const UNKNOWN_ICON = 'dialog-question-symbolic';

export class DependenciesGroup {
    /**
     * @param {object} params
     * @param {Adw.PreferencesWindow} params.window - Destino de los avisos.
     */
    constructor({window}) {
        this._window = window;
        /** @type {Map<string, string | null>} Estado por id; null si no se pudo comprobar. */
        this._states = new Map();
        /** @type {Map<string, {row: Adw.ActionRow, icon: Gtk.Image, button: Gtk.Button}>} */
        this._rows = new Map();
        this._dock = null;
        this._stopWatchingDock = null;
        this._installing = false;

        this.group = new Adw.PreferencesGroup({
            title: _('Dependencias'),
            description: _('Aplicaciones y ajustes del sistema que completan algunas funciones. La extension funciona sin ellas.'),
        });
        const refreshButton = new Gtk.Button({
            icon_name: 'view-refresh-symbolic',
            tooltip_text: _('Comprobar de nuevo'),
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        refreshButton.connect('clicked', () => this.refresh());
        this.group.set_header_suffix(refreshButton);

        DEPENDENCIES.forEach(dependency => this.group.add(this._buildRow(dependency)));
        this.group.add(this._buildInstallRow());
        this.group.connect('destroy', () => this._stopWatchingDock?.());
        this.refresh();
    }

    /** Vuelve a comprobar todas las dependencias y actualiza las filas. */
    refresh() {
        this._states.set('dock', this._detectDock());
        this._states.set('weatherApp', findDesktopApp(WEATHER_DESKTOP_IDS) ? DependencyState.OK : DependencyState.MISSING);
        this._states.set('weatherLocation', readSavedWeatherPlace() ? DependencyState.OK : DependencyState.MISSING);
        this._states.set('calendarApp', findDesktopApp(CALENDAR_DESKTOP_IDS) ? DependencyState.OK : DependencyState.MISSING);
        this._states.set('git', GLib.find_program_in_path('git') ? DependencyState.OK : DependencyState.MISSING);
        DEPENDENCIES.forEach(dependency => this._updateRow(dependency));
        this._updateInstallRow();
    }

    /**
     * @param {string} message
     */
    _toast(message) {
        this._window.add_toast(new Adw.Toast({title: message, timeout: 4}));
    }

    /**
     * @param {import('../core/dependencies.js').Dependency} dependency
     * @returns {Adw.ActionRow}
     */
    _buildRow(dependency) {
        const row = new Adw.ActionRow({title: _(dependency.title)});
        const icon = new Gtk.Image({icon_name: UNKNOWN_ICON});
        row.add_prefix(icon);
        const button = new Gtk.Button({valign: Gtk.Align.CENTER, visible: false});
        button.connect('clicked', () => this._runRowAction(dependency.id));
        row.add_suffix(button);
        this._rows.set(dependency.id, {row, icon, button});
        return row;
    }

    /**
     * @param {import('../core/dependencies.js').Dependency} dependency
     */
    _updateRow(dependency) {
        const {row, icon, button} = this._rows.get(dependency.id);
        const state = this._states.get(dependency.id) ?? null;
        icon.icon_name = STATE_ICONS[state] ?? UNKNOWN_ICON;
        row.subtitle = `${_(dependency.purpose)}. ${describeState(dependency, state, this._states)}`;

        const action = this._rowAction(dependency.id, state);
        button.visible = action !== null;
        if (action)
            button.label = action;
    }

    /**
     * @param {string} id
     * @param {string | null} state
     * @returns {string | null} Texto del boton de la fila, o null si no tiene.
     */
    _rowAction(id, state) {
        if (id === 'dock' && state === DependencyState.DISABLED && this._dock?.canChange)
            return _('Activar');
        if (id === 'weatherLocation' && state === DependencyState.MISSING &&
            this._states.get('weatherApp') === DependencyState.OK)
            return _('Abrir Tiempo');
        return null;
    }

    /**
     * @param {string} id
     */
    _runRowAction(id) {
        if (id === 'dock')
            this._enableDock().catch(logUnexpected);
        else if (id === 'weatherLocation')
            this._openWeatherApp();
    }

    /** @returns {string | null} */
    _detectDock() {
        this._stopWatchingDock?.();
        this._stopWatchingDock = null;
        try {
            this._dock = DockExtension.find();
        } catch (error) {
            if (!(error instanceof GLib.Error))
                throw error;
            console.warn(`[widget-manager] No se pudo comprobar el dock: ${error.message}`);
            this._dock = null;
            return null;
        }
        if (!this._dock)
            return DependencyState.MISSING;
        // Si se activa o desactiva desde la aplicacion Extensiones, la fila
        // se entera sin tener que pulsar "Comprobar de nuevo".
        this._stopWatchingDock = this._dock.watch(() => this.refresh());
        return this._dock.active ? DependencyState.OK : DependencyState.DISABLED;
    }

    async _enableDock() {
        if (!await this._dock.setActive(true))
            this._toast(_`GNOME Shell no permitio activar ${this._dock.name}`);
    }

    _openWeatherApp() {
        const app = findDesktopApp(WEATHER_DESKTOP_IDS);
        try {
            app?.launch([], null);
            this._toast(_('Anade tu ciudad en Tiempo y pulsa "Comprobar de nuevo"'));
        } catch (error) {
            if (!(error instanceof GLib.Error))
                throw error;
            this._toast(_`No se pudo abrir Tiempo: ${error.message}`);
        }
    }

    /** @returns {Adw.ActionRow} */
    _buildInstallRow() {
        this._installRow = new Adw.ActionRow({title: _('Instalar lo que falta')});
        this._installButton = new Gtk.Button({
            label: _('Instalar'),
            valign: Gtk.Align.CENTER,
            css_classes: ['suggested-action'],
        });
        this._installButton.connect('clicked', () => this._install().catch(logUnexpected));
        this._installRow.add_suffix(this._installButton);
        return this._installRow;
    }

    _updateInstallRow() {
        if (this._installing)
            return;
        const packages = packagesToInstall(DEPENDENCIES, this._states);
        const hasTools = GLib.find_program_in_path('pkexec') && GLib.find_program_in_path('apt-get');
        if (packages.length === 0) {
            this._installRow.subtitle = _('No falta ningun paquete');
        } else if (!hasTools) {
            this._installRow.subtitle = _`Sin apt ni pkexec no se puede instalar desde aqui. Instala a mano: ${packages.join(' ')}`;
        } else {
            this._installRow.subtitle = _`Con apt: ${packages.join(', ')}. Pedira la contrasena de administrador. ` +
                _('Si apt no los encuentra, ejecuta antes "sudo apt update"');
        }
        this._installButton.sensitive = packages.length > 0 && Boolean(hasTools);
    }

    async _install() {
        let command;
        try {
            command = buildInstallCommand(packagesToInstall(DEPENDENCIES, this._states));
        } catch (error) {
            if (!(error instanceof DependencyError))
                throw error;
            this._toast(error.message);
            return;
        }

        this._installing = true;
        this._installButton.sensitive = false;
        this._installButton.label = _('Instalando...');
        try {
            const {success, exitStatus, output} = await runCommand(command, INSTALL_TIMEOUT_SECONDS);
            if (success) {
                // Una extension de dock recien instalada no la ve GNOME Shell
                // hasta que se vuelve a entrar en la sesion.
                this._toast(_('Dependencias instaladas. Si se instalo el dock, cierra sesion y vuelve a entrar'));
            } else {
                const reason = exitStatus === null
                    ? _`Tiempo agotado (${INSTALL_TIMEOUT_SECONDS} s)`
                    : describeInstallFailure(exitStatus, output);
                this._installRow.subtitle = reason;
                this._toast(_`No se pudo instalar: ${reason}`);
            }
        } catch (error) {
            if (!(error instanceof GLib.Error))
                throw error;
            this._toast(_`No se pudo lanzar la instalacion: ${error.message}`);
        } finally {
            this._installing = false;
            this._installButton.label = _('Instalar');
            this.refresh();
        }
    }
}

/**
 * Descripcion del estado para el subtitulo de la fila.
 *
 * @param {import('../core/dependencies.js').Dependency} dependency
 * @param {string | null} state
 * @param {Map<string, string | null>} states - Para la ubicacion, que depende de la app Tiempo.
 * @returns {string}
 */
function describeState(dependency, state, states) {
    if (state === null)
        return _('No se pudo comprobar.');
    if (state === DependencyState.OK)
        return _('Correcto.');
    if (state === DependencyState.DISABLED)
        return _('Instalado pero desactivado.');
    if (dependency.id === 'weatherLocation') {
        return states.get('weatherApp') === DependencyState.OK
            ? _('Sin ubicacion: anade tu ciudad en Tiempo.')
            : _('Instala antes GNOME Tiempo.');
    }
    return _`Falta (paquete ${dependency.packageName}).`;
}

/**
 * Busca la primera aplicacion instalada de la lista. Gio.DesktopAppInfo mira
 * en XDG_DATA_DIRS, asi que tambien encuentra las instaladas con flatpak.
 *
 * @param {ReadonlyArray<string>} desktopIds
 * @returns {Gio.DesktopAppInfo | null}
 */
function findDesktopApp(desktopIds) {
    for (const desktopId of desktopIds) {
        const app = Gio.DesktopAppInfo.new(desktopId);
        if (app)
            return app;
    }
    return null;
}

/**
 * Ejecuta un argv sin shell intermedia y con limite de tiempo.
 *
 * @param {Array<string>} argv
 * @param {number} timeoutSeconds
 * @returns {Promise<{success: boolean, exitStatus: number | null, output: string}>}
 *   exitStatus es null si se agoto el tiempo.
 * @throws {GLib.Error} Si no se puede lanzar el proceso.
 */
async function runCommand(argv, timeoutSeconds) {
    const subprocess = Gio.Subprocess.new(argv,
        Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_MERGE);
    let timedOut = false;
    const timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, timeoutSeconds, () => {
        timedOut = true;
        // Solo corta mientras pkexec pide la contrasena: cuando apt ya corre
        // como root el usuario no puede matarlo y se espera a que termine.
        subprocess.force_exit();
        return GLib.SOURCE_REMOVE;
    });
    try {
        const [stdout] = await subprocess.communicate_utf8_async(null, null);
        if (timedOut)
            return {success: false, exitStatus: null, output: ''};
        return {success: subprocess.get_successful(), exitStatus: subprocess.get_exit_status(), output: stdout ?? ''};
    } finally {
        if (!timedOut)
            GLib.source_remove(timeoutId);
    }
}

/**
 * @param {Error} error
 */
function logUnexpected(error) {
    console.error(`[widget-manager] Error inesperado en dependencias: ${error.message}`);
}
