/**
 * Pagina "Apariencia": tema comun de las tarjetas y formato de los widgets.
 */

import Adw from 'gi://Adw';

import {_, N_} from '../core/i18n.js';
import {THEME_MODE_AUTO} from '../core/theme.js';
import {choiceRow, colorRow, entryRow, group, spinRow, switchRow} from './rows.js';

const THEME_CHOICES = [
    ['manual', N_('Elegidos a mano')],
    [THEME_MODE_AUTO, N_('Los de GNOME')],
];
const FIRST_DAY_CHOICES = [
    [1, N_('Lunes')],
    [0, N_('Domingo')],
    [6, N_('Sabado')],
];

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildAppearancePage(settings) {
    const page = new Adw.PreferencesPage({title: _('Apariencia'), icon_name: 'applications-graphics-symbolic'});

    const cardGroup = group(_('Tarjetas'), _('Se aplica a todos los widgets salvo a los que tengan estilo propio.'));
    cardGroup.add(choiceRow({
        settings,
        key: 'theme-mode',
        title: _('Colores'),
        subtitle: _('Los de GNOME siguen el estilo claro u oscuro y, desde GNOME 47, el color de acento'),
        choices: THEME_CHOICES,
        read: () => settings.get_string('theme-mode'),
        write: value => settings.set_string('theme-mode', value),
    }));
    const manualRows = [
        colorRow(settings, 'card-color', _('Color de fondo')),
        colorRow(settings, 'foreground-color', _('Color del texto')),
        colorRow(settings, 'accent-color', _('Color de acento')),
    ];
    manualRows.forEach(row => cardGroup.add(row));
    const syncManual = () => manualRows.forEach(row => {
        row.sensitive = settings.get_string('theme-mode') !== THEME_MODE_AUTO;
    });
    syncManual();
    const handlerId = settings.connect('changed::theme-mode', syncManual);
    page.connect('destroy', () => settings.disconnect(handlerId));
    cardGroup.add(spinRow(settings, 'card-opacity', _('Opacidad del fondo'),
        {lower: 0, upper: 1, step: 0.05, digits: 2}));
    cardGroup.add(spinRow(settings, 'corner-radius', _('Radio de las esquinas (px)'), {lower: 0, upper: 64, step: 2}));
    cardGroup.add(entryRow(settings, 'font-family', _('Tipografia (vacio = la del sistema)')));
    page.add(cardGroup);

    const formatGroup = group(_('Formato'));
    formatGroup.add(switchRow(settings, 'clock-24h', _('Reloj de 24 horas')));
    formatGroup.add(choiceRow({
        settings,
        key: 'calendar-first-day',
        title: _('Primer dia de la semana'),
        choices: FIRST_DAY_CHOICES,
        read: () => settings.get_int('calendar-first-day'),
        write: value => settings.set_int('calendar-first-day', value),
    }));
    page.add(formatGroup);

    return page;
}
