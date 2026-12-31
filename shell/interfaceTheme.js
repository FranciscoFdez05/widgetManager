/**
 * Estilo claro u oscuro y color de acento de GNOME. Solo depende de Gio, asi
 * que lo usan tanto la shell como las preferencias.
 */

import Gio from 'gi://Gio';

const INTERFACE_SCHEMA = 'org.gnome.desktop.interface';
const SCHEME_KEY = 'color-scheme';
// Existe desde GNOME 47.
const ACCENT_KEY = 'accent-color';

export class InterfaceTheme {
    constructor() {
        this._settings = new Gio.Settings({schema_id: INTERFACE_SCHEMA});
        this._hasAccent = this._settings.settings_schema.has_key(ACCENT_KEY);
        this._handlerIds = [];
    }

    /** @returns {import('../core/theme.js').InterfaceStyle} */
    read() {
        return {
            dark: this._settings.get_string(SCHEME_KEY) === 'prefer-dark',
            accent: this._hasAccent ? this._settings.get_string(ACCENT_KEY) : null,
        };
    }

    /**
     * @param {() => void} callback
     */
    connectChanged(callback) {
        const keys = this._hasAccent ? [SCHEME_KEY, ACCENT_KEY] : [SCHEME_KEY];
        for (const key of keys)
            this._handlerIds.push(this._settings.connect(`changed::${key}`, () => callback()));
    }

    destroy() {
        this._handlerIds.forEach(id => this._settings.disconnect(id));
        this._handlerIds = [];
    }
}
