/**
 * Adapter sobre los ajustes del Ubuntu Dock (fork de Dash to Dock).
 *
 * No se reimplementa el dock: se editan sus propias claves de GSettings,
 * que el dock aplica en caliente. Como las claves y los valores de los
 * enumerados cambian entre versiones, todo se consulta al esquema instalado
 * en lugar de suponerlo.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const DOCK_SCHEMA_ID = 'org.gnome.shell.extensions.dash-to-dock';

/** Carpetas donde puede estar el esquema si no esta instalado globalmente. */
const EXTENSION_SCHEMA_DIRS = [
    [GLib.get_user_data_dir(), 'gnome-shell', 'extensions', 'dash-to-dock@micxgx.gmail.com', 'schemas'],
    ['/usr/share', 'gnome-shell', 'extensions', 'ubuntu-dock@ubuntu.com', 'schemas'],
    ['/usr/share', 'gnome-shell', 'extensions', 'dash-to-dock@micxgx.gmail.com', 'schemas'],
];

export class DockSettings {
    /**
     * Busca el esquema del dock en el sistema y en las carpetas de extension.
     *
     * @returns {DockSettings | null} Null si no hay ningun dock instalado.
     */
    static load() {
        const defaultSource = Gio.SettingsSchemaSource.get_default();
        const schema = defaultSource?.lookup(DOCK_SCHEMA_ID, true) ?? findInExtensionDirs(defaultSource);
        return schema ? new DockSettings(schema) : null;
    }

    /**
     * @param {Gio.SettingsSchema} schema
     */
    constructor(schema) {
        this._schema = schema;
        this.settings = new Gio.Settings({settings_schema: schema});
    }

    /**
     * @param {string} key
     * @returns {boolean}
     */
    has(key) {
        return this._schema.has_key(key);
    }

    /**
     * @param {string} key
     * @returns {string} Tipo GVariant de la clave, por ejemplo `b`, `d` o `s`.
     */
    typeOf(key) {
        return this._schema.get_key(key).get_value_type().dup_string();
    }

    /**
     * @param {string} key
     * @returns {Array<string>} Valores admitidos si la clave es un enumerado; si no, vacio.
     */
    enumValues(key) {
        const [kind, values] = this._schema.get_key(key).get_range().recursiveUnpack();
        return kind === 'enum' ? values : [];
    }
}

/**
 * @param {Gio.SettingsSchemaSource | null} parent
 * @returns {Gio.SettingsSchema | null}
 */
function findInExtensionDirs(parent) {
    for (const parts of EXTENSION_SCHEMA_DIRS) {
        const dir = GLib.build_filenamev(parts);
        if (!GLib.file_test(GLib.build_filenamev([dir, 'gschemas.compiled']), GLib.FileTest.EXISTS))
            continue;
        try {
            const source = Gio.SettingsSchemaSource.new_from_directory(dir, parent, false);
            const schema = source.lookup(DOCK_SCHEMA_ID, false);
            if (schema)
                return schema;
        } catch (error) {
            console.warn(`[widget-manager] No se pudo leer el esquema del dock en ${dir}: ${error.message}`);
        }
    }
    return null;
}
