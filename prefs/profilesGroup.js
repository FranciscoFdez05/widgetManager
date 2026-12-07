/**
 * Grupo de preferencias de perfiles de disposicion: guardar la disposicion
 * actual con un nombre, cargar o borrar perfiles y exportar o importar la
 * disposicion a un fichero JSON.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {LayoutError, parseLayout, serializeLayout} from '../core/layoutModel.js';
import {
    deleteProfile,
    parseProfiles,
    ProfileError,
    profileNames,
    saveProfile,
    serializeProfiles,
} from '../core/profiles.js';

const PROFILES_KEY = 'profiles';
const MAX_IMPORT_BYTES = 1024 * 1024;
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

export class ProfilesGroup {
    /**
     * @param {Gio.Settings} settings
     * @param {import('../core/layoutStore.js').LayoutStore} store
     * @param {Adw.PreferencesWindow} window - Padre de los dialogos y destino de los avisos.
     */
    constructor(settings, store, window) {
        this._settings = settings;
        this._store = store;
        this._window = window;
        this._rows = [];

        this.group = new Adw.PreferencesGroup({
            title: 'Perfiles de disposicion',
            description: 'Guarda la disposicion actual (posiciones, tamanos y configuracion) para recuperarla despues.',
        });
        this.group.add(this._buildSaveRow());
        this.group.add(this._buildFileRow());

        this._refresh();
        const handlerId = settings.connect(`changed::${PROFILES_KEY}`, () => this._refresh());
        this.group.connect('destroy', () => settings.disconnect(handlerId));
    }

    /**
     * @param {string} message
     */
    _toast(message) {
        this._window.add_toast(new Adw.Toast({title: message, timeout: 3}));
    }

    /** @returns {Record<string, object>} */
    _loadProfiles() {
        return parseProfiles(this._settings.get_string(PROFILES_KEY));
    }

    /**
     * @param {Record<string, object>} profiles
     */
    _saveProfiles(profiles) {
        this._settings.set_string(PROFILES_KEY, serializeProfiles(profiles));
    }

    /** @returns {Adw.EntryRow} */
    _buildSaveRow() {
        const row = new Adw.EntryRow({title: 'Guardar la disposicion actual como...', show_apply_button: true});
        row.connect('apply', () => {
            try {
                this._saveProfiles(saveProfile(this._loadProfiles(), row.text, this._store.load()));
                this._toast(`Perfil "${row.text.trim()}" guardado`);
                row.text = '';
            } catch (error) {
                if (!(error instanceof ProfileError))
                    throw error;
                this._toast(error.message);
            }
        });
        return row;
    }

    /** @returns {Adw.ActionRow} */
    _buildFileRow() {
        const row = new Adw.ActionRow({title: 'Fichero', subtitle: 'Exporta o importa la disposicion actual en JSON'});
        const exportButton = new Gtk.Button({label: 'Exportar', valign: Gtk.Align.CENTER});
        const importButton = new Gtk.Button({label: 'Importar', valign: Gtk.Align.CENTER});
        exportButton.connect('clicked', () => this._exportLayout());
        importButton.connect('clicked', () => this._importLayout());
        row.add_suffix(exportButton);
        row.add_suffix(importButton);
        return row;
    }

    _refresh() {
        this._rows.forEach(row => this.group.remove(row));
        const profiles = this._loadProfiles();
        this._rows = profileNames(profiles).map(name => this._buildProfileRow(name, profiles[name]));
        this._rows.forEach(row => this.group.add(row));
    }

    /**
     * @param {string} name
     * @param {import('../core/layoutModel.js').Layout} layout
     * @returns {Adw.ActionRow}
     */
    _buildProfileRow(name, layout) {
        const row = new Adw.ActionRow({title: name, subtitle: `${layout.widgets.length} widgets`});
        const loadButton = new Gtk.Button({label: 'Cargar', valign: Gtk.Align.CENTER});
        loadButton.connect('clicked', () => {
            this._store.save(layout);
            this._toast(`Perfil "${name}" cargado`);
        });
        const deleteButton = new Gtk.Button({
            icon_name: 'user-trash-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: 'Borrar perfil',
            css_classes: ['flat'],
        });
        deleteButton.connect('clicked', () => this._saveProfiles(deleteProfile(this._loadProfiles(), name)));
        row.add_suffix(loadButton);
        row.add_suffix(deleteButton);
        return row;
    }

    _exportLayout() {
        const dialog = new Gtk.FileDialog({title: 'Exportar disposicion', initial_name: 'widget-manager-layout.json'});
        dialog.save(this._window, null, (_dialog, result) => {
            try {
                const file = dialog.save_finish(result);
                const bytes = encoder.encode(serializeLayout(this._store.load()));
                file.replace_contents(bytes, null, false, Gio.FileCreateFlags.REPLACE_DESTINATION, null);
                this._toast('Disposicion exportada');
            } catch (error) {
                if (!isDismissed(error))
                    this._toast(`No se pudo exportar: ${error.message}`);
            }
        });
    }

    _importLayout() {
        const dialog = new Gtk.FileDialog({title: 'Importar disposicion'});
        dialog.open(this._window, null, (_dialog, result) => {
            try {
                const file = dialog.open_finish(result);
                const size = file.query_info('standard::size', Gio.FileQueryInfoFlags.NONE, null).get_size();
                if (size > MAX_IMPORT_BYTES)
                    throw new LayoutError('El fichero es demasiado grande para ser una disposicion');
                const [, contents] = file.load_contents(null);
                // parseLayout valida y descarta lo que no sea una disposicion correcta.
                this._store.save(parseLayout(decoder.decode(contents)));
                this._toast('Disposicion importada');
            } catch (error) {
                if (!isDismissed(error))
                    this._toast(`No se pudo importar: ${error.message}`);
            }
        });
    }
}
