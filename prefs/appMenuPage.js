/**
 * Pagina "Menu": menu de aplicaciones de la barra superior.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {_, N_} from '../core/i18n.js';
import {MENU_LAYOUT_GROUPS} from '../core/appMenuModel.js';
import {menuLayoutSketch} from '../core/previewSketches.js';
import {normalizeHex} from '../core/theme.js';
import {choiceRow, colorRow, entryRow, group, navigationRow, spinRow, switchRow} from './rows.js';
import {SketchGallery} from './sketchGallery.js';

const LAYOUT_LABELS = Object.freeze({
    'classic': N_('Categorias con iconos y accesos'),
    'sidebar-places': N_('Lista navegable y columna de lugares'),
    'categories-right': N_('Categorias de texto y aplicaciones'),
    'categories-hover': N_('Categorias al pasar el raton'),
    'rail-categories': N_('Barra de favoritos y categorias'),
    'header-categories': N_('Cabecera de usuario y categorias'),
    'grid': N_('Ancladas y mas usadas'),
    'pinned-list': N_('Ancladas en rejilla'),
    'header-grid': N_('Cabecera con buscador y categorias'),
    'rail-grid': N_('Avatar grande y rejilla'),
    'tabs': N_('Pestanas abajo'),
    'folders': N_('Rejilla y carpetas abajo'),
    'two-column': N_('Rejilla y columna de lugares'),
    'sleek': N_('Ancladas y columna con avatar'),
    'icon-categories': N_('Estrecho con categorias navegables'),
    'dash': N_('Rejilla y categorias abajo'),
    'rail-list-tiles': N_('Barra, lista y mosaico'),
    'zest': N_('Lugares a la izquierda y buscador abajo'),
    'centered-grid': N_('Rejilla de iconos grandes'),
    'paged-grid': N_('Rejilla o categorias'),
    'overview': N_('Cuadricula de aplicaciones de GNOME'),
    'runner': N_('Solo buscador, centrado'),
    'raven': N_('Panel lateral a toda la altura'),
    'compact': N_('Compacto: una sola lista'),
});

/** Claves cuyos cambios obligan a redibujar los bocetos del menu. */
const PALETTE_KEYS = ['appmenu-background-color', 'appmenu-foreground-color', 'accent-color'];

const POSITION_CHOICES = [
    ['left', N_('Izquierda')],
    ['center', N_('Centro')],
    ['right', N_('Derecha')],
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
 * Pagina principal corta, al estilo de ArcMenu: el interruptor arriba y el
 * resto agrupado en filas que abren subpaginas.
 *
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildAppMenuPage(settings) {
    const page = new Adw.PreferencesPage({title: _('Menu'), icon_name: 'view-app-grid-symbolic'});

    const mainGroup = group(_('Menu de aplicaciones'),
        _('Menu propio en la barra superior, con varios disenos. Para ocultar el boton de Actividades usa la pagina Barra superior.'));
    mainGroup.add(switchRow(settings, 'appmenu-enabled', _('Mostrar el menu')));
    const shortcut = settings.get_strv('appmenu-toggle').join(', ') || _('sin asignar');
    mainGroup.add(new Adw.ActionRow({
        title: _('Atajo de teclado'),
        // Los atajos llevan `<` y `>`, que se tomarian por marcado.
        subtitle: _`${GLib.markup_escape_text(shortcut, -1)} (se cambia con dconf en /org/gnome/shell/extensions/widget-manager/appmenu-toggle)`,
    }));
    page.add(mainGroup);

    const lookGroup = group(_('Que aspecto debe tener el menu'));
    lookGroup.add(buildLayoutRow(settings));
    lookGroup.add(navigationRow({
        iconName: 'applications-graphics-symbolic',
        title: _('Tema del menu'),
        subtitle: _('Colores, opacidad del fondo y esquinas'),
        buildContent: () => [buildStyleGroup(settings)],
    }));
    lookGroup.add(navigationRow({
        iconName: 'view-fullscreen-symbolic',
        title: _('Tamano y disposicion'),
        subtitle: _('Anchura, altura, columnas de la rejilla y tamano de los iconos'),
        buildContent: () => [buildSizeGroup(settings)],
    }));
    lookGroup.add(navigationRow({
        iconName: 'go-top-symbolic',
        title: _('Boton del menu'),
        subtitle: _('Posicion en la barra, icono y texto'),
        buildContent: () => [buildButtonGroup(settings)],
    }));
    page.add(lookGroup);

    const contentGroup = group(_('Que deberia aparecer en el menu'));
    contentGroup.add(navigationRow({
        iconName: 'view-list-symbolic',
        title: _('Contenido'),
        subtitle: _('Mas usadas, accesos rapidos, botones de sesion y usuario'),
        buildContent: () => [buildContentGroup(settings)],
    }));
    page.add(contentGroup);

    for (const dependent of [lookGroup, contentGroup])
        settings.bind('appmenu-enabled', dependent, 'sensitive', Gio.SettingsBindFlags.GET);

    return page;
}

/**
 * Fila "Diseno del menu". El subtitulo muestra el diseno activo para no
 * tener que entrar a comprobarlo.
 *
 * @param {Gio.Settings} settings
 * @returns {Adw.ActionRow}
 */
function buildLayoutRow(settings) {
    const row = navigationRow({
        iconName: 'view-grid-symbolic',
        title: _('Diseno del menu'),
        buildContent: () => buildLayoutGroups(settings),
    });
    const sync = () => {
        const layout = settings.get_string('appmenu-layout');
        row.subtitle = _`Actual: ${_(LAYOUT_LABELS[layout] ?? layout)}`;
    };
    sync();
    const handlerId = settings.connect('changed::appmenu-layout', sync);
    row.connect('destroy', () => settings.disconnect(handlerId));
    return row;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildStyleGroup(settings) {
    const styleGroup = group(_('Tema'));
    styleGroup.add(colorRow(settings, 'appmenu-background-color', _('Color de fondo')));
    styleGroup.add(spinRow(settings, 'appmenu-opacity', _('Opacidad del fondo'), {lower: 0, upper: 1, step: 0.05, digits: 2},
        _('0 = totalmente transparente')));
    styleGroup.add(colorRow(settings, 'appmenu-foreground-color', _('Color del texto')));
    styleGroup.add(spinRow(settings, 'appmenu-radius', _('Radio de las esquinas (px)'), {lower: 0, upper: 40, step: 2}));
    return styleGroup;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildSizeGroup(settings) {
    const sizeGroup = group(_('Tamano'));
    sizeGroup.add(spinRow(settings, 'appmenu-width', _('Anchura (px)'), {lower: 280, upper: 1400, step: 10}));
    sizeGroup.add(spinRow(settings, 'appmenu-height', _('Altura (px)'), {lower: 280, upper: 1200, step: 10}));
    sizeGroup.add(spinRow(settings, 'appmenu-grid-columns', _('Columnas de la rejilla'), {lower: 3, upper: 10, step: 1}));
    sizeGroup.add(spinRow(settings, 'appmenu-grid-icon-size', _('Iconos de la rejilla (px)'), {lower: 24, upper: 96, step: 4}));
    sizeGroup.add(spinRow(settings, 'appmenu-list-icon-size', _('Iconos de las listas (px)'), {lower: 16, upper: 48, step: 2}));
    return sizeGroup;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildButtonGroup(settings) {
    const buttonGroup = group(_('Boton'));
    buttonGroup.add(stringChoiceRow(settings, 'appmenu-position', _('Posicion en la barra'), POSITION_CHOICES));
    buttonGroup.add(switchRow(settings, 'appmenu-show-icon', _('Mostrar icono')));
    buttonGroup.add(entryRow(settings, 'appmenu-icon', _('Icono (nombre del tema o ruta a una imagen)')));
    buttonGroup.add(entryRow(settings, 'appmenu-label', _('Texto (vacio = solo icono)')));
    return buttonGroup;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildContentGroup(settings) {
    const contentGroup = group(_('Contenido'));
    contentGroup.add(switchRow(settings, 'appmenu-show-recent', _('Aplicaciones mas usadas')));
    contentGroup.add(switchRow(settings, 'appmenu-show-quick-links', _('Accesos a Archivos, Ajustes y Terminal')));
    contentGroup.add(switchRow(settings, 'appmenu-show-session-buttons', _('Botones de sesion'),
        _('Bloquear, cerrar sesion, suspender, reiniciar y apagar')));
    contentGroup.add(switchRow(settings, 'appmenu-show-user', _('Nombre del usuario')));
    return contentGroup;
}

/**
 * Una galeria por grupo de disenos, con un boceto de cada uno pintado con
 * los colores del menu. Entre todas solo queda marcado el diseno elegido.
 *
 * @param {Gio.Settings} settings
 * @returns {Array<Adw.PreferencesGroup>}
 */
function buildLayoutGroups(settings) {
    const getPalette = () => ({
        background: normalizeHex(settings.get_string('appmenu-background-color'), '#1e1e22'),
        foreground: normalizeHex(settings.get_string('appmenu-foreground-color'), '#ffffff'),
        accent: normalizeHex(settings.get_string('accent-color'), '#e0609a'),
    });
    return MENU_LAYOUT_GROUPS.map((layoutGroupInfo, index) => {
        const description = index === 0 ? _('Pulsa un boceto para cambiar el aspecto del menu.') : '';
        const layoutGroup = group(_`Diseno: ${_(layoutGroupInfo.label).toLowerCase()}`, description);
        const gallery = new SketchGallery({
            items: layoutGroupInfo.layouts.map(id => ({id, label: _(LAYOUT_LABELS[id] ?? id), sketch: menuLayoutSketch(id)})),
            getPalette,
            tileSize: {width: 200, height: 170},
            maxPerLine: 3,
            selected: settings.get_string('appmenu-layout'),
            onChoose: id => settings.set_string('appmenu-layout', id),
            watch: {settings, keys: PALETTE_KEYS},
            allowNone: true,
        });
        const handlerId = settings.connect('changed::appmenu-layout', () => gallery.select(settings.get_string('appmenu-layout')));
        gallery.widget.connect('destroy', () => settings.disconnect(handlerId));
        layoutGroup.add(gallery.widget);
        return layoutGroup;
    });
}
