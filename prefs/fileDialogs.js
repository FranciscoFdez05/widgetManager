/**
 * Guardar y abrir ficheros de texto con el selector de GTK.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../core/i18n.js';

const MAX_IMPORT_BYTES = 4 * 1024 * 1024;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * @param {unknown} error
 * @returns {boolean} True si el usuario cerro el dialogo de ficheros.
 */
function isDismissed(error) {
    return error instanceof GLib.Error &&
        (error.matches(Gtk.DialogError, Gtk.DialogError.DISMISSED) ||
         error.matches(Gtk.DialogError, Gtk.DialogError.CANCELLED));
}

/**
 * @param {object} params
 * @param {Gtk.Window} params.window
 * @param {string} params.title
 * @param {string} params.initialName
 * @param {() => string} params.getText
 * @param {() => void} params.onDone
 * @param {(error: Error) => void} params.onError
 */
export function saveTextFile({window, title, initialName, getText, onDone, onError}) {
    const dialog = new Gtk.FileDialog({title, initial_name: initialName});
    dialog.save(window, null, (_dialog, result) => {
        try {
            dialog.save_finish(result).replace_contents(
                encoder.encode(getText()), null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
            onDone();
        } catch (error) {
            if (!isDismissed(error))
                onError(error);
        }
    });
}

/**
 * @param {object} params
 * @param {Gtk.Window} params.window
 * @param {string} params.title
 * @param {(text: string) => void} params.onText - Sus errores tambien llegan a `onError`.
 * @param {(error: Error) => void} params.onError
 */
export function openTextFile({window, title, onText, onError}) {
    const dialog = new Gtk.FileDialog({title});
    dialog.open(window, null, (_dialog, result) => {
        try {
            const file = dialog.open_finish(result);
            const size = file.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size();
            if (size > MAX_IMPORT_BYTES)
                throw new Error(_('El fichero es demasiado grande'));
            const [, contents] = file.load_contents(null);
            onText(decoder.decode(contents));
        } catch (error) {
            if (!isDismissed(error))
                onError(error);
        }
    });
}
