/**
 * Pagina "General": modo edicion y rejilla.
 */

import Adw from 'gi://Adw';
import GLib from 'gi://GLib';

import {_} from '../core/i18n.js';
import {group, spinRow, switchRow} from './rows.js';

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildGeneralPage(settings) {
    const page = new Adw.PreferencesPage({title: _('General'), icon_name: 'preferences-system-symbolic'});

    const editGroup = group(_('Edicion'),
        _('En modo edicion los widgets se arrastran, se redimensionan desde los bordes y se alinean desde su menu. Tras pulsar uno: flechas para moverlo, Mayus+flechas para el tamano, Ctrl+D para duplicarlo, Supr para eliminarlo, Ctrl+Z y Ctrl+Mayus+Z para deshacer y rehacer, y Esc para terminar.'));
    editGroup.add(switchRow(settings, 'edit-mode', _('Modo edicion')));
    editGroup.add(switchRow(settings, 'show-grid', _('Mostrar la rejilla al editar')));
    const shortcut = settings.get_strv('toggle-edit-mode').join(', ') || _('sin asignar');
    editGroup.add(new Adw.ActionRow({
        title: _('Atajo de teclado'),
        // Los atajos llevan `<` y `>`, que se tomarian por marcado.
        subtitle: _`${GLib.markup_escape_text(shortcut, -1)} (se cambia con dconf en /org/gnome/shell/extensions/widget-manager/toggle-edit-mode)`,
    }));
    page.add(editGroup);

    const gridGroup = group(_('Rejilla'));
    gridGroup.add(spinRow(settings, 'cell-size', _('Tamano de celda (px)'), {lower: 24, upper: 160, step: 4}));
    gridGroup.add(spinRow(settings, 'cell-gap', _('Separacion entre celdas (px)'), {lower: 0, upper: 48, step: 2}));
    gridGroup.add(spinRow(settings, 'grid-margin', _('Margen con los bordes (px)'), {lower: 0, upper: 200, step: 4}));
    gridGroup.add(spinRow(settings, 'monitor-index', _('Monitor'), {lower: -1, upper: 16, step: 1},
        _('Monitor principal de los widgets; -1 usa el del sistema. A los demas se mueven desde el menu de cada widget')));
    page.add(gridGroup);

    return page;
}
