/**
 * Grupo de preferencias para exportar e importar toda la configuracion.
 */

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {_} from '../core/i18n.js';
import {exportConfig, importConfig} from '../shell/settingsSnapshot.js';
import {openTextFile, saveTextFile} from './fileDialogs.js';
import {group} from './rows.js';

/**
 * @param {Gio.Settings} settings
 * @param {Adw.PreferencesWindow} window
 * @returns {Adw.PreferencesGroup}
 */
export function buildBackupGroup(settings, window) {
    const toast = title => window.add_toast(new Adw.Toast({title, timeout: 5}));
    const backupGroup = group(_('Copia de seguridad'));
    const row = new Adw.ActionRow({
        title: _('Toda la configuracion'),
        subtitle: _('Widgets, notas, perfiles, apariencia, barra y menu. Los ajustes propios del Ubuntu Dock no se incluyen'),
    });

    const exportButton = new Gtk.Button({label: _('Exportar'), valign: Gtk.Align.CENTER});
    exportButton.connect('clicked', () => saveTextFile({
        window,
        title: _('Exportar configuracion'),
        initialName: 'widget-manager-config.json',
        getText: () => exportConfig(settings),
        onDone: () => toast(_('Configuracion exportada')),
        onError: error => toast(_`No se pudo exportar: ${error.message}`),
    }));

    const importButton = new Gtk.Button({label: _('Importar'), valign: Gtk.Align.CENTER});
    importButton.connect('clicked', () => openTextFile({
        window,
        title: _('Importar configuracion'),
        onText: text => {
            const {skipped, disabled} = importConfig(settings, text);
            const notes = [
                skipped > 0 ? _`${skipped} ajustes no validos ignorados` : '',
                disabled > 0 ? _`${disabled} scripts desactivados: revisalos antes de activarlos` : '',
            ].filter(Boolean);
            toast([_('Configuracion importada'), ...notes].join('. '));
        },
        onError: error => toast(_`No se pudo importar: ${error.message}`),
    }));

    row.add_suffix(exportButton);
    row.add_suffix(importButton);
    backupGroup.add(row);
    return backupGroup;
}
