/**
 * Pagina "Menu": menu de aplicaciones de la barra superior.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';

import {choiceRow, colorRow, entryRow, group, spinRow, switchRow} from './rows.js';

const LAYOUT_CHOICES = [
    ['classic', 'Clasico: categorias y aplicaciones'],
    ['grid', 'Rejilla: ancladas y mas usadas'],
    ['compact', 'Compacto: una sola lista'],
];

const POSITION_CHOICES = [
    ['left', 'Izquierda'],
    ['center', 'Centro'],
    ['right', 'Derecha'],
];

/**
 * @param {Gio.Settings} settings
 * @param {string} key - Clave de texto con valores fijos.
 * @param {string} title
 * @param {Array<[string, string]>} choices
 * @returns {Adw.ComboRow}
 */
function stringChoiceRow(settings, key, title, choices) {
    return choiceRow({
        settings,
        key,
        title,
        choices,
        read: () => settings.get_string(key),
        write: value => settings.set_string(key, value),
    });
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildAppMenuPage(settings) {
    const page = new Adw.PreferencesPage({title: 'Menu', icon_name: 'view-app-grid-symbolic'});

    const mainGroup = group('Menu de aplicaciones',
        'Menu propio en la barra superior, con varios disenos. Para ocultar el boton de Actividades usa la pagina Barra superior.');
    mainGroup.add(switchRow(settings, 'appmenu-enabled', 'Mostrar el menu'));
    mainGroup.add(stringChoiceRow(settings, 'appmenu-layout', 'Diseno', LAYOUT_CHOICES));
    mainGroup.add(stringChoiceRow(settings, 'appmenu-position', 'Posicion en la barra', POSITION_CHOICES));
    const shortcut = settings.get_strv('appmenu-toggle').join(', ') || 'sin asignar';
    mainGroup.add(new Adw.ActionRow({
        title: 'Atajo de teclado',
        subtitle: `${shortcut} (se cambia con dconf en /org/gnome/shell/extensions/widget-manager/appmenu-toggle)`,
    }));
    page.add(mainGroup);

    const buttonGroup = group('Boton');
    buttonGroup.add(switchRow(settings, 'appmenu-show-icon', 'Mostrar icono'));
    buttonGroup.add(entryRow(settings, 'appmenu-icon', 'Icono (nombre del tema o ruta a una imagen)'));
    buttonGroup.add(entryRow(settings, 'appmenu-label', 'Texto (vacio = solo icono)'));
    page.add(buttonGroup);

    const sizeGroup = group('Tamano');
    sizeGroup.add(spinRow(settings, 'appmenu-width', 'Anchura (px)', {lower: 280, upper: 1400, step: 10}));
    sizeGroup.add(spinRow(settings, 'appmenu-height', 'Altura (px)', {lower: 280, upper: 1200, step: 10}));
    sizeGroup.add(spinRow(settings, 'appmenu-grid-columns', 'Columnas de la rejilla', {lower: 3, upper: 10, step: 1}));
    sizeGroup.add(spinRow(settings, 'appmenu-grid-icon-size', 'Iconos de la rejilla (px)', {lower: 24, upper: 96, step: 4}));
    sizeGroup.add(spinRow(settings, 'appmenu-list-icon-size', 'Iconos de las listas (px)', {lower: 16, upper: 48, step: 2}));
    page.add(sizeGroup);

    const styleGroup = group('Apariencia');
    styleGroup.add(colorRow(settings, 'appmenu-background-color', 'Color de fondo'));
    styleGroup.add(spinRow(settings, 'appmenu-opacity', 'Opacidad del fondo', {lower: 0, upper: 1, step: 0.05, digits: 2},
        '0 = totalmente transparente'));
    styleGroup.add(colorRow(settings, 'appmenu-foreground-color', 'Color del texto'));
    styleGroup.add(spinRow(settings, 'appmenu-radius', 'Radio de las esquinas (px)', {lower: 0, upper: 40, step: 2}));
    page.add(styleGroup);

    const contentGroup = group('Contenido');
    contentGroup.add(switchRow(settings, 'appmenu-show-recent', 'Aplicaciones mas usadas'));
    contentGroup.add(switchRow(settings, 'appmenu-show-quick-links', 'Accesos a Archivos, Ajustes y Terminal'));
    contentGroup.add(switchRow(settings, 'appmenu-show-session-buttons', 'Botones de sesion',
        'Bloquear, cerrar sesion, suspender, reiniciar y apagar'));
    contentGroup.add(switchRow(settings, 'appmenu-show-user', 'Nombre del usuario'));
    page.add(contentGroup);

    for (const dependent of [buttonGroup, sizeGroup, styleGroup, contentGroup])
        settings.bind('appmenu-enabled', dependent, 'sensitive', Gio.SettingsBindFlags.GET);

    return page;
}
