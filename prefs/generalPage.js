/**
 * Pagina "General": modo edicion y rejilla.
 */

import Adw from 'gi://Adw';

import {group, spinRow, switchRow} from './rows.js';

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildGeneralPage(settings) {
    const page = new Adw.PreferencesPage({title: 'General', icon_name: 'preferences-system-symbolic'});

    const editGroup = group('Edicion',
        'En modo edicion los widgets se arrastran, se redimensionan desde la esquina y se alinean desde su menu.');
    editGroup.add(switchRow(settings, 'edit-mode', 'Modo edicion'));
    editGroup.add(switchRow(settings, 'show-grid', 'Mostrar la rejilla al editar'));
    const shortcut = settings.get_strv('toggle-edit-mode').join(', ') || 'sin asignar';
    editGroup.add(new Adw.ActionRow({
        title: 'Atajo de teclado',
        subtitle: `${shortcut} (se cambia con dconf en /org/gnome/shell/extensions/widget-manager/toggle-edit-mode)`,
    }));
    page.add(editGroup);

    const gridGroup = group('Rejilla');
    gridGroup.add(spinRow(settings, 'cell-size', 'Tamano de celda (px)', {lower: 24, upper: 160, step: 4}));
    gridGroup.add(spinRow(settings, 'cell-gap', 'Separacion entre celdas (px)', {lower: 0, upper: 48, step: 2}));
    gridGroup.add(spinRow(settings, 'grid-margin', 'Margen con los bordes (px)', {lower: 0, upper: 200, step: 4}));
    gridGroup.add(spinRow(settings, 'monitor-index', 'Monitor', {lower: -1, upper: 16, step: 1},
        '-1 usa el monitor principal'));
    page.add(gridGroup);

    return page;
}
