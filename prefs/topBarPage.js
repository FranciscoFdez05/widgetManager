/**
 * Pagina "Barra superior".
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {choiceRow, colorRow, group, spinRow, switchRow} from './rows.js';

const PANEL_STYLE_CHOICES = [
    ['docked', 'Pegada arriba'],
    ['floating', 'En bloque (flotante)'],
];

const CLOCK_POSITIONS = [
    ['left', 'Izquierda'],
    ['center', 'Centro'],
    ['right', 'Derecha'],
];

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildTopBarPage(settings) {
    const page = new Adw.PreferencesPage({title: 'Barra superior', icon_name: 'go-top-symbolic'});

    const mainGroup = group('Barra superior',
        'Si otra extension (Just Perfection, Blur my Shell) tambien modifica la barra, los ajustes pueden pisarse entre si.');
    mainGroup.add(switchRow(settings, 'topbar-enabled', 'Personalizar la barra superior'));
    page.add(mainGroup);

    const styleGroup = group('Estilo');
    styleGroup.add(choiceRow({
        settings,
        key: 'topbar-style',
        title: 'Estilo de la barra',
        choices: PANEL_STYLE_CHOICES,
        read: () => settings.get_string('topbar-style'),
        write: value => settings.set_string('topbar-style', value),
    }));
    styleGroup.add(spinRow(settings, 'topbar-height', 'Altura (px)', {lower: 0, upper: 64, step: 1},
        '0 = la del tema'));
    page.add(styleGroup);

    const floatingGroup = group('Bloque flotante', 'Solo se aplica con el estilo "En bloque".');
    floatingGroup.add(spinRow(settings, 'topbar-margin', 'Separacion con los bordes (px)', {lower: 0, upper: 48, step: 1}));
    floatingGroup.add(spinRow(settings, 'topbar-radius', 'Radio de las esquinas (px)', {lower: 0, upper: 32, step: 1}));
    floatingGroup.add(spinRow(settings, 'topbar-border-width', 'Grosor del borde (px)', {lower: 0, upper: 6, step: 1},
        '0 = sin borde'));
    floatingGroup.add(colorRow(settings, 'topbar-border-color', 'Color del borde'));
    floatingGroup.add(spinRow(settings, 'topbar-border-opacity', 'Opacidad del borde',
        {lower: 0, upper: 1, step: 0.05, digits: 2}));
    floatingGroup.add(switchRow(settings, 'topbar-shadow', 'Sombra'));
    page.add(floatingGroup);

    const backgroundGroup = group('Fondo');
    backgroundGroup.add(colorRow(settings, 'topbar-color', 'Color'));
    backgroundGroup.add(spinRow(settings, 'topbar-opacity', 'Opacidad', {lower: 0, upper: 1, step: 0.05, digits: 2},
        '0 = totalmente transparente'));
    backgroundGroup.add(switchRow(settings, 'topbar-dynamic-opacity', 'Transparencia dinamica',
        'Usa otra opacidad cuando una ventana toca la barra (por ejemplo, al maximizar)'));
    const windowOpacityRow = spinRow(settings, 'topbar-window-opacity', 'Opacidad con una ventana tocando la barra',
        {lower: 0, upper: 1, step: 0.05, digits: 2});
    backgroundGroup.add(windowOpacityRow);
    page.add(backgroundGroup);

    const itemsGroup = group('Elementos visibles');
    itemsGroup.add(switchRow(settings, 'topbar-show-activities', 'Actividades / espacios de trabajo'));
    itemsGroup.add(switchRow(settings, 'topbar-show-clock', 'Reloj'));
    itemsGroup.add(choiceRow({
        settings,
        key: 'topbar-clock-position',
        title: 'Posicion del reloj',
        choices: CLOCK_POSITIONS,
        read: () => settings.get_string('topbar-clock-position'),
        write: value => settings.set_string('topbar-clock-position', value),
    }));
    itemsGroup.add(switchRow(settings, 'topbar-show-quick-settings', 'Ajustes rapidos (red, sonido, bateria)'));
    page.add(itemsGroup);

    // Los grupos dependientes solo tienen efecto con el interruptor general.
    settings.bind('topbar-enabled', styleGroup, 'sensitive', Gio.SettingsBindFlags.GET);
    settings.bind('topbar-enabled', backgroundGroup, 'sensitive', Gio.SettingsBindFlags.GET);
    settings.bind('topbar-enabled', itemsGroup, 'sensitive', Gio.SettingsBindFlags.GET);
    settings.bind('topbar-dynamic-opacity', windowOpacityRow, 'sensitive', Gio.SettingsBindFlags.GET);
    syncSensitivity(settings, floatingGroup,
        () => settings.get_boolean('topbar-enabled') && settings.get_string('topbar-style') === 'floating',
        ['topbar-enabled', 'topbar-style']);

    return page;
}

/**
 * Activa o desactiva un widget segun una condicion de varias claves, algo
 * que `Gio.Settings.bind` no puede expresar.
 *
 * @param {Gio.Settings} settings
 * @param {Gtk.Widget} widget
 * @param {() => boolean} isSensitive
 * @param {Array<string>} keys - Claves que pueden cambiar la condicion.
 */
function syncSensitivity(settings, widget, isSensitive, keys) {
    const sync = () => {
        widget.sensitive = isSensitive();
    };
    sync();
    const handlerIds = keys.map(key => settings.connect(`changed::${key}`, sync));
    widget.connect('destroy', () => handlerIds.forEach(id => settings.disconnect(id)));
}
