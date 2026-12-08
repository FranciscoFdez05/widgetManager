/**
 * Ajustes propios sobre el Ubuntu Dock (separacion del borde e icono del
 * boton de mostrar aplicaciones), aplicados con una hoja de estilos que se
 * carga en el tema de GNOME Shell.
 *
 * El dock no se toca: si no esta instalado las reglas no coinciden con
 * nada, y al desactivar la extension se descarga la hoja y el dock vuelve
 * a su aspecto original.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {buildDockStylesheet, isIconPath, readDockOptions} from '../core/dockStyles.js';

/** Tamano al que se busca un icono del tema; el dock lo reduce si hace falta. */
const THEME_ICON_LOOKUP_SIZE = 128;

const STYLESHEET_DIR = GLib.build_filenamev([GLib.get_user_cache_dir(), 'widget-manager']);
const STYLESHEET_PATH = GLib.build_filenamev([STYLESHEET_DIR, 'dock.css']);

export class DockController {
    /**
     * @param {Gio.Settings} settings - Ajustes de la extension.
     */
    constructor(settings) {
        this._settings = settings;
        this._stylesheet = Gio.File.new_for_path(STYLESHEET_PATH);
        this._loaded = false;
        this._handlerId = 0;
    }

    enable() {
        this._handlerId = this._settings.connect('changed', (_settings, key) => {
            if (key.startsWith('dock-'))
                this._apply();
        });
        this._apply();
    }

    disable() {
        if (this._handlerId) {
            this._settings.disconnect(this._handlerId);
            this._handlerId = 0;
        }
        this._unload();
    }

    _apply() {
        this._unload();
        const options = readDockOptions(this._settings);
        const css = buildDockStylesheet({
            margin: options.margin,
            iconUri: resolveIconUri(options.showAppsIcon),
        });
        if (!css)
            return;
        try {
            writeStylesheet(css);
            currentTheme().load_stylesheet(this._stylesheet);
            this._loaded = true;
        } catch (error) {
            console.error(`[widget-manager] No se pudo aplicar el estilo del dock: ${error.message}`);
        }
    }

    _unload() {
        if (!this._loaded)
            return;
        // Se pide el tema actual y no el de enable(): al cambiar el tema de
        // la shell se crea otro y GNOME le traspasa las hojas cargadas.
        currentTheme().unload_stylesheet(this._stylesheet);
        this._loaded = false;
    }
}

/**
 * @returns {St.Theme}
 */
function currentTheme() {
    return St.ThemeContext.get_for_stage(global.stage).get_theme();
}

/**
 * @param {string} css
 * @throws {GLib.Error} Si no se puede crear la carpeta o escribir el archivo.
 */
function writeStylesheet(css) {
    if (GLib.mkdir_with_parents(STYLESHEET_DIR, 0o700) !== 0)
        throw new Error(`no se pudo crear ${STYLESHEET_DIR}`);
    GLib.file_set_contents(STYLESHEET_PATH, new TextEncoder().encode(css));
}

/**
 * Convierte el valor configurado en la URI de una imagen existente.
 *
 * @param {string} value - Nombre de icono del tema o ruta a una imagen.
 * @returns {string | null} Null si esta vacio o no se encuentra, para dejar el icono del tema.
 */
function resolveIconUri(value) {
    if (!value)
        return null;
    const file = isIconPath(value) ? fileFromPath(value) : themeIconFile(value);
    if (!file?.query_exists(null)) {
        console.warn(`[widget-manager] No se encuentra el icono del dock "${value}"`);
        return null;
    }
    return file.get_uri();
}

/**
 * @param {string} value - Ruta absoluta, `~/...` o URI `file://`.
 * @returns {Gio.File}
 */
function fileFromPath(value) {
    if (value.startsWith('file://'))
        return Gio.File.new_for_uri(value);
    if (value.startsWith('~/'))
        return Gio.File.new_for_path(GLib.build_filenamev([GLib.get_home_dir(), value.slice(2)]));
    return Gio.File.new_for_path(value);
}

/**
 * Busca el archivo de un icono del tema. La hoja de estilos necesita un
 * archivo: un icono simbolico se vera con sus colores originales, sin
 * adaptarse al color del tema.
 *
 * @param {string} iconName
 * @returns {Gio.File | null}
 */
function themeIconFile(iconName) {
    const info = new St.IconTheme().lookup_icon(iconName, THEME_ICON_LOOKUP_SIZE, 0);
    const filename = info?.get_filename();
    return filename ? Gio.File.new_for_path(filename) : null;
}
