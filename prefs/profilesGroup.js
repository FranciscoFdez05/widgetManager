/**
 * Grupo de preferencias de perfiles de disposicion: guardar la disposicion
 * actual con un nombre, cargar o borrar perfiles y exportar o importar la
 * disposicion a un fichero JSON.
 */

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {_} from '../core/i18n.js';
import {disableCommands} from '../core/importSafety.js';
import {parseLayout, serializeLayout} from '../core/layoutModel.js';
import {
    deleteProfile,
    parseProfiles,
    ProfileError,
    profileNames,
    saveProfile,
    serializeProfiles,
} from '../core/profiles.js';
import {applyProfile, readProfileSettings} from '../shell/settingsSnapshot.js';
import {openTextFile, saveTextFile} from './fileDialogs.js';

const PROFILES_KEY = 'profiles';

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
            title: _('Perfiles de disposicion'),
            description: _('Guarda la disposicion actual (posiciones, tamanos y configuracion) para recuperarla despues.'),
        });
        this._settingsRow = new Adw.SwitchRow({
            title: _('Incluir apariencia, barra, menu y dock'),
            subtitle: _('Al cargar el perfil se recuperan tambien esos ajustes'),
        });
        this.group.add(this._settingsRow);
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
        const row = new Adw.EntryRow({title: _('Guardar la disposicion actual como...'), show_apply_button: true});
        row.connect('apply', () => {
            try {
                const layout = this._store.load();
                this._saveProfiles(saveProfile(this._loadProfiles(), row.text, this._settingsRow.active
                    ? {...layout, settings: readProfileSettings(this._settings)}
                    : layout));
                this._toast(_`Perfil "${row.text.trim()}" guardado`);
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
        const row = new Adw.ActionRow({title: _('Fichero'), subtitle: _('Exporta o importa la disposicion actual en JSON')});
        const exportButton = new Gtk.Button({label: _('Exportar'), valign: Gtk.Align.CENTER});
        const importButton = new Gtk.Button({label: _('Importar'), valign: Gtk.Align.CENTER});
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
        const row = new Adw.ActionRow({
            use_markup: false,
            title: name,
            subtitle: layout.settings
                ? _`${layout.widgets.length} widgets, apariencia y barra`
                : _`${layout.widgets.length} widgets`,
        });
        const loadButton = new Gtk.Button({label: _('Cargar'), valign: Gtk.Align.CENTER});
        loadButton.connect('clicked', () => {
            applyProfile(this._settings, this._store, name, layout);
            this._toast(_`Perfil "${name}" cargado`);
        });
        const deleteButton = new Gtk.Button({
            icon_name: 'user-trash-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: _('Borrar perfil'),
            css_classes: ['flat'],
        });
        deleteButton.connect('clicked', () => this._saveProfiles(deleteProfile(this._loadProfiles(), name)));
        row.add_suffix(loadButton);
        row.add_suffix(deleteButton);
        return row;
    }

    _exportLayout() {
        saveTextFile({
            window: this._window,
            title: _('Exportar disposicion'),
            initialName: 'widget-manager-layout.json',
            getText: () => serializeLayout(this._store.load()),
            onDone: () => this._toast(_('Disposicion exportada')),
            onError: error => this._toast(_`No se pudo exportar: ${error.message}`),
        });
    }

    _importLayout() {
        openTextFile({
            window: this._window,
            title: _('Importar disposicion'),
            onText: text => {
                // parseLayout valida y descarta lo que no sea una disposicion correcta.
                const {layout, disabled} = disableCommands(parseLayout(text));
                this._store.save(layout);
                this._toast(disabled > 0
                    ? _`Disposicion importada. ${disabled} scripts desactivados: revisalos antes de activarlos`
                    : _('Disposicion importada'));
            },
            onError: error => this._toast(_`No se pudo importar: ${error.message}`),
        });
    }
}
