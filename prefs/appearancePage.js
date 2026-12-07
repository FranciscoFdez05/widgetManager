/**
 * Pagina "Apariencia": tema comun de las tarjetas y formato de los widgets.
 */

import Adw from 'gi://Adw';

import {choiceRow, colorRow, entryRow, group, spinRow, switchRow} from './rows.js';

const FIRST_DAY_CHOICES = [
    [1, 'Lunes'],
    [0, 'Domingo'],
    [6, 'Sabado'],
];

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildAppearancePage(settings) {
    const page = new Adw.PreferencesPage({title: 'Apariencia', icon_name: 'applications-graphics-symbolic'});

    const cardGroup = group('Tarjetas', 'Se aplica a todos los widgets salvo a los que tengan estilo propio.');
    cardGroup.add(colorRow(settings, 'card-color', 'Color de fondo'));
    cardGroup.add(spinRow(settings, 'card-opacity', 'Opacidad del fondo',
        {lower: 0, upper: 1, step: 0.05, digits: 2}));
    cardGroup.add(colorRow(settings, 'foreground-color', 'Color del texto'));
    cardGroup.add(colorRow(settings, 'accent-color', 'Color de acento'));
    cardGroup.add(spinRow(settings, 'corner-radius', 'Radio de las esquinas (px)', {lower: 0, upper: 64, step: 2}));
    cardGroup.add(entryRow(settings, 'font-family', 'Tipografia (vacio = la del sistema)'));
    page.add(cardGroup);

    const formatGroup = group('Formato');
    formatGroup.add(switchRow(settings, 'clock-24h', 'Reloj de 24 horas'));
    formatGroup.add(choiceRow({
        settings,
        key: 'calendar-first-day',
        title: 'Primer dia de la semana',
        choices: FIRST_DAY_CHOICES,
        read: () => settings.get_int('calendar-first-day'),
        write: value => settings.set_int('calendar-first-day', value),
    }));
    page.add(formatGroup);

    return page;
}
