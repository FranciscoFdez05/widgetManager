/**
 * Constructores de filas de libadwaita enlazadas a GSettings. Evitan
 * repetir en cada pagina el mismo codigo de enlace y sincronizacion.
 */

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

/**
 * @param {Gio.Settings} settings
 * @param {string} key - Clave booleana.
 * @param {string} title
 * @param {string} [subtitle]
 * @returns {Adw.SwitchRow}
 */
export function switchRow(settings, key, title, subtitle = '') {
    const row = new Adw.SwitchRow({title, subtitle});
    settings.bind(key, row, 'active', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/**
 * @param {Gio.Settings} settings
 * @param {string} key - Clave entera o doble.
 * @param {string} title
 * @param {{lower: number, upper: number, step: number, digits?: number}} range
 * @param {string} [subtitle]
 * @returns {Adw.SpinRow}
 */
export function spinRow(settings, key, title, {lower, upper, step, digits = 0}, subtitle = '') {
    const row = new Adw.SpinRow({
        title,
        subtitle,
        digits,
        adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 10}),
    });
    settings.bind(key, row, 'value', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/**
 * @param {Gio.Settings} settings
 * @param {string} key - Clave de texto.
 * @param {string} title
 * @returns {Adw.EntryRow}
 */
export function entryRow(settings, key, title) {
    const row = new Adw.EntryRow({title});
    settings.bind(key, row, 'text', Gio.SettingsBindFlags.DEFAULT);
    return row;
}

/**
 * Fila de seleccion generica. Recibe funciones de lectura y escritura para
 * servir tanto a claves de texto como enteras.
 *
 * @param {object} params
 * @param {Gio.Settings} params.settings
 * @param {string} params.key - Clave a observar para refrescar la fila.
 * @param {string} params.title
 * @param {string} [params.subtitle]
 * @param {Array<[unknown, string]>} params.choices - Pares [valor, etiqueta].
 * @param {() => unknown} params.read
 * @param {(value: unknown) => void} params.write
 * @returns {Adw.ComboRow}
 */
export function choiceRow({settings, key, title, subtitle = '', choices, read, write}) {
    const row = new Adw.ComboRow({
        title,
        subtitle,
        model: Gtk.StringList.new(choices.map(([, label]) => label)),
    });
    const sync = () => {
        const index = choices.findIndex(([value]) => value === read());
        if (index >= 0 && row.selected !== index)
            row.selected = index;
    };
    sync();
    row.connect('notify::selected', () => {
        const choice = choices[row.selected];
        if (choice && choice[0] !== read())
            write(choice[0]);
    });
    const handlerId = settings.connect(`changed::${key}`, sync);
    row.connect('destroy', () => settings.disconnect(handlerId));
    return row;
}

/**
 * @param {Gio.Settings} settings
 * @param {string} key - Clave de texto con un color `#rrggbb`.
 * @param {string} title
 * @param {string} [subtitle]
 * @returns {Adw.ActionRow}
 */
export function colorRow(settings, key, title, subtitle = '') {
    const row = new Adw.ActionRow({title, subtitle});
    const button = new Gtk.ColorDialogButton({
        dialog: new Gtk.ColorDialog({with_alpha: false}),
        valign: Gtk.Align.CENTER,
    });
    const sync = () => {
        const rgba = new Gdk.RGBA();
        if (rgba.parse(settings.get_string(key)) && !rgba.equal(button.rgba))
            button.rgba = rgba;
    };
    sync();
    button.connect('notify::rgba', () => {
        const hex = rgbaToHex(button.rgba);
        if (hex !== settings.get_string(key))
            settings.set_string(key, hex);
    });
    const handlerId = settings.connect(`changed::${key}`, sync);
    row.connect('destroy', () => settings.disconnect(handlerId));
    row.add_suffix(button);
    row.activatable_widget = button;
    return row;
}

/**
 * @param {Gdk.RGBA} rgba
 * @returns {string} `#rrggbb`.
 */
export function rgbaToHex(rgba) {
    const toHex = component => Math.round(component * 255).toString(16).padStart(2, '0');
    return `#${toHex(rgba.red)}${toHex(rgba.green)}${toHex(rgba.blue)}`;
}

/**
 * @param {string} title
 * @param {string} [description]
 * @returns {Adw.PreferencesGroup}
 */
export function group(title, description = '') {
    return new Adw.PreferencesGroup({title, description});
}
