/**
 * Pagina "Barra superior": vista previa en vivo, que elementos mostrar,
 * forma (pegada o en bloque), fondo y transparencia dinamica.
 *
 * El orden sigue la frecuencia de uso: primero lo que se ve (vista previa
 * y contenido) y despues el estilo. Las opciones que no aplican al estilo
 * elegido se ocultan en lugar de quedar en gris, para no confundir.
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {toggleIslandItem} from '../core/shellStyles.js';
import {choiceRow, colorRow, group, navigationRow, spinRow, switchRow} from './rows.js';
import {TopBarPreview} from './topBarPreview.js';

const PANEL_STYLE_CHOICES = [
    ['docked', 'Pegada arriba'],
    ['floating', 'En bloque (flotante)'],
];

const CLOCK_POSITIONS = [
    ['left', 'Izquierda'],
    ['center', 'Centro'],
    ['right', 'Derecha'],
];

/** Claves de org.gnome.desktop.interface que controlan el texto del reloj. */
const SYSTEM_CLOCK_SWITCHES = [
    ['clock-show-weekday', 'Dia de la semana'],
    ['clock-show-date', 'Fecha'],
    ['clock-show-seconds', 'Segundos'],
];

/** Elementos que pueden llevar isla, en el orden en que aparecen en la barra. */
const ISLAND_CHOICES = [
    ['appMenu', 'Menu de aplicaciones'],
    ['activities', 'Actividades'],
    ['clock', 'Reloj'],
    ['a11y', 'Accesibilidad'],
    ['keyboard', 'Distribucion de teclado'],
    ['quickSettings', 'Ajustes rapidos', 'Red, sonido, bateria y apagado en una sola pildora'],
];

const PERCENT_SLIDER_WIDTH = 220;

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesPage}
 */
export function buildTopBarPage(settings) {
    const page = new Adw.PreferencesPage({title: 'Barra superior', icon_name: 'go-top-symbolic'});
    const preview = new TopBarPreview(settings);

    page.add(buildPreviewGroup(preview));
    page.add(buildMainGroup(settings));

    const contentGroup = buildContentGroup(settings, preview.interfaceSettings);
    page.add(contentGroup);

    // Las opciones de estilo van en subpaginas, al estilo de ArcMenu; la
    // vista previa y el contenido quedan a la vista por ser lo mas usado.
    const lookGroup = group('Que aspecto debe tener la barra');
    const floatingRow = navigationRow({
        iconName: 'view-fullscreen-symbolic',
        title: 'Bloque flotante',
        subtitle: 'Separacion con los bordes, esquinas, sombra y borde',
        buildContent: () => withPreview(settings, buildFloatingGroup(settings)),
    });
    const lookRows = [
        navigationRow({
            iconName: 'preferences-system-symbolic',
            title: 'Forma',
            subtitle: 'Pegada arriba o en bloque, y altura',
            buildContent: () => withPreview(settings, buildShapeGroup(settings)),
        }),
        floatingRow,
        navigationRow({
            iconName: 'applications-graphics-symbolic',
            title: 'Fondo',
            subtitle: 'Color, opacidad y transparencia dinamica',
            buildContent: () => withPreview(settings, buildBackgroundGroup(settings)),
        }),
        navigationRow({
            iconName: 'view-app-grid-symbolic',
            title: 'Islas',
            subtitle: 'Fondo propio para cada elemento de la barra',
            buildContent: () => withPreview(settings, buildIslandGroup(settings)),
        }),
    ];
    lookRows.forEach(row => lookGroup.add(row));
    page.add(lookGroup);

    // Sin personalizar, la extension no toca la barra: el resto no aplica.
    for (const dependent of [...contentGroup.customRows, lookGroup])
        settings.bind('topbar-enabled', dependent, 'sensitive', Gio.SettingsBindFlags.GET);
    syncWhen(settings, ['topbar-style'], () => {
        floatingRow.visible = settings.get_string('topbar-style') === 'floating';
    }, floatingRow);

    return page;
}

/**
 * Antepone una vista previa propia a una subpagina: la de la pagina
 * principal no se ve mientras se edita dentro. Cada vista previa se
 * desconecta de GSettings al destruirse con su subpagina.
 *
 * @param {Gio.Settings} settings
 * @param {Adw.PreferencesGroup} settingsGroup
 * @returns {Array<Adw.PreferencesGroup>}
 */
function withPreview(settings, settingsGroup) {
    return [buildPreviewGroup(new TopBarPreview(settings)), settingsGroup];
}

/**
 * @param {TopBarPreview} preview
 * @returns {Adw.PreferencesGroup}
 */
function buildPreviewGroup(preview) {
    const previewGroup = group('Vista previa',
        'Se actualiza con cada ajuste. El boton de la derecha simula una ventana maximizada.');
    previewGroup.header_suffix = preview.windowToggle;
    previewGroup.add(preview.widget);
    return previewGroup;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildMainGroup(settings) {
    const mainGroup = group('',
        'Si otra extension (Just Perfection, Blur my Shell) tambien modifica la barra, los ajustes pueden pisarse entre si.');
    mainGroup.add(switchRow(settings, 'topbar-enabled', 'Personalizar la barra superior',
        'Desactivado, se usa la barra del tema sin cambios'));
    return mainGroup;
}

/**
 * Grupo "Que mostrar". Devuelve en `customRows` las filas que dependen de
 * `topbar-enabled`; el menu de aplicaciones funciona aunque no se
 * personalice la barra y queda fuera.
 *
 * @param {Gio.Settings} settings
 * @param {Gio.Settings | null} interfaceSettings - Ajustes del reloj del sistema.
 * @returns {Adw.PreferencesGroup & {customRows: Array<Gtk.Widget>}}
 */
function buildContentGroup(settings, interfaceSettings) {
    const contentGroup = group('Que mostrar', 'Elementos visibles en la barra y su posicion.');
    const customRows = [
        switchRow(settings, 'topbar-show-activities', 'Actividades', 'Boton de espacios de trabajo, a la izquierda'),
        buildClockRow(settings, interfaceSettings),
        switchRow(settings, 'topbar-show-quick-settings', 'Ajustes rapidos', 'Red, sonido, bateria y apagado'),
        switchRow(settings, 'topbar-show-keyboard', 'Distribucion de teclado',
            'GNOME solo la muestra si hay mas de una distribucion configurada'),
        switchRow(settings, 'topbar-show-a11y', 'Menu de accesibilidad',
            'GNOME solo lo muestra si esta activado en Ajustes > Accesibilidad'),
    ];
    customRows.forEach(row => contentGroup.add(row));
    contentGroup.add(switchRow(settings, 'appmenu-enabled', 'Menu de aplicaciones',
        'Diseno, icono y posicion en la pestana Menu'));
    contentGroup.customRows = customRows;
    return contentGroup;
}

/**
 * Fila desplegable del reloj: su interruptor lo muestra u oculta y dentro
 * estan la posicion y el formato.
 *
 * @param {Gio.Settings} settings
 * @param {Gio.Settings | null} interfaceSettings
 * @returns {Adw.ExpanderRow}
 */
function buildClockRow(settings, interfaceSettings) {
    const row = new Adw.ExpanderRow({
        title: 'Reloj',
        subtitle: 'Posicion y formato',
        show_enable_switch: true,
    });
    settings.bind('topbar-show-clock', row, 'enable-expansion', Gio.SettingsBindFlags.DEFAULT);
    row.add_row(choiceRow({
        settings,
        key: 'topbar-clock-position',
        title: 'Posicion',
        choices: CLOCK_POSITIONS,
        read: () => settings.get_string('topbar-clock-position'),
        write: value => settings.set_string('topbar-clock-position', value),
    }));
    // El formato es un ajuste del sistema: GNOME no permite cambiarlo por
    // extension, asi que se edita la clave original y afecta a toda la sesion.
    if (interfaceSettings) {
        for (const [key, title] of SYSTEM_CLOCK_SWITCHES)
            row.add_row(switchRow(interfaceSettings, key, title, 'Ajuste del sistema'));
    }
    return row;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildShapeGroup(settings) {
    const shapeGroup = group('Forma');
    shapeGroup.add(choiceRow({
        settings,
        key: 'topbar-style',
        title: 'Estilo',
        subtitle: 'En bloque, la barra se separa de los bordes con esquinas redondeadas',
        choices: PANEL_STYLE_CHOICES,
        read: () => settings.get_string('topbar-style'),
        write: value => settings.set_string('topbar-style', value),
    }));
    shapeGroup.add(spinRow(settings, 'topbar-height', 'Altura (px)', {lower: 0, upper: 64, step: 1},
        '0 = la del tema'));
    return shapeGroup;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildFloatingGroup(settings) {
    const floatingGroup = group('Bloque flotante');
    floatingGroup.add(spinRow(settings, 'topbar-margin', 'Separacion con los bordes (px)', {lower: 0, upper: 48, step: 1}));
    floatingGroup.add(spinRow(settings, 'topbar-radius', 'Radio de las esquinas (px)', {lower: 0, upper: 32, step: 1}));
    floatingGroup.add(switchRow(settings, 'topbar-shadow', 'Sombra'));

    const borderRow = new Adw.ExpanderRow({title: 'Borde', subtitle: 'Grosor, color y opacidad'});
    borderRow.add_row(spinRow(settings, 'topbar-border-width', 'Grosor (px)', {lower: 0, upper: 6, step: 1},
        '0 = sin borde'));
    borderRow.add_row(colorRow(settings, 'topbar-border-color', 'Color'));
    borderRow.add_row(percentRow(settings, 'topbar-border-opacity', 'Opacidad'));
    floatingGroup.add(borderRow);
    return floatingGroup;
}

/**
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildBackgroundGroup(settings) {
    const backgroundGroup = group('Fondo');
    backgroundGroup.add(colorRow(settings, 'topbar-color', 'Color'));
    backgroundGroup.add(percentRow(settings, 'topbar-opacity', 'Opacidad', '0 % = totalmente transparente'));

    const dynamicRow = new Adw.ExpanderRow({
        title: 'Transparencia dinamica',
        subtitle: 'Otra opacidad cuando una ventana toca la barra (por ejemplo, al maximizar)',
        show_enable_switch: true,
    });
    settings.bind('topbar-dynamic-opacity', dynamicRow, 'enable-expansion', Gio.SettingsBindFlags.DEFAULT);
    dynamicRow.add_row(percentRow(settings, 'topbar-window-opacity', 'Opacidad con una ventana'));
    backgroundGroup.add(dynamicRow);
    return backgroundGroup;
}

/**
 * Grupo "Islas": fondo propio por elemento. Con la barra transparente los
 * elementos con isla quedan como pildoras flotando y el resto sin fondo.
 *
 * @param {Gio.Settings} settings
 * @returns {Adw.PreferencesGroup}
 */
function buildIslandGroup(settings) {
    const islandGroup = group('Islas',
        'Fondo propio para cada elemento. Con la opacidad de la barra al 0 % quedan como pildoras sueltas.');
    for (const [item, title, subtitle = ''] of ISLAND_CHOICES)
        islandGroup.add(islandSwitchRow(settings, item, title, subtitle));

    const styleRow = new Adw.ExpanderRow({title: 'Aspecto de las islas', subtitle: 'Color, opacidad y esquinas'});
    styleRow.add_row(colorRow(settings, 'topbar-island-color', 'Color'));
    styleRow.add_row(percentRow(settings, 'topbar-island-opacity', 'Opacidad'));
    styleRow.add_row(spinRow(settings, 'topbar-island-radius', 'Radio de las esquinas (px)',
        {lower: 0, upper: 99, step: 1}, '99 = pildora'));
    islandGroup.add(styleRow);
    return islandGroup;
}

/**
 * Interruptor que anade o quita un elemento de `topbar-island-items`.
 * `Gio.Settings.bind` no sirve porque la clave es una lista.
 *
 * @param {Gio.Settings} settings
 * @param {string} item - Valor de ISLAND_ITEMS.
 * @param {string} title
 * @param {string} [subtitle]
 * @returns {Adw.SwitchRow}
 */
function islandSwitchRow(settings, item, title, subtitle = '') {
    const row = new Adw.SwitchRow({title, subtitle});
    syncWhen(settings, ['topbar-island-items'], () => {
        const active = settings.get_strv('topbar-island-items').includes(item);
        if (row.active !== active)
            row.active = active;
    }, row);
    row.connect('notify::active', () => {
        const current = settings.get_strv('topbar-island-items');
        if (current.includes(item) !== row.active)
            settings.set_strv('topbar-island-items', toggleIslandItem(current, item, row.active));
    });
    return row;
}

/**
 * Fila con un deslizador para una clave doble 0..1 que se muestra en
 * porcentaje, mas legible que un numero decimal.
 *
 * @param {Gio.Settings} settings
 * @param {string} key - Clave doble entre 0 y 1.
 * @param {string} title
 * @param {string} [subtitle]
 * @returns {Adw.ActionRow}
 */
function percentRow(settings, key, title, subtitle = '') {
    const row = new Adw.ActionRow({title, subtitle});
    const scale = new Gtk.Scale({
        orientation: Gtk.Orientation.HORIZONTAL,
        adjustment: new Gtk.Adjustment({lower: 0, upper: 1, step_increment: 0.05, page_increment: 0.1}),
        draw_value: true,
        value_pos: Gtk.PositionType.LEFT,
        digits: 2,
        width_request: PERCENT_SLIDER_WIDTH,
        valign: Gtk.Align.CENTER,
    });
    scale.set_format_value_func((_scale, value) => `${Math.round(value * 100)} %`);
    settings.bind(key, scale.adjustment, 'value', Gio.SettingsBindFlags.DEFAULT);
    row.add_suffix(scale);
    return row;
}

/**
 * Ejecuta `apply` ahora y cada vez que cambie alguna de las claves, algo
 * que `Gio.Settings.bind` no puede expresar cuando la condicion no es una
 * copia directa del valor.
 *
 * @param {Gio.Settings} settings
 * @param {Array<string>} keys
 * @param {() => void} apply
 * @param {Gtk.Widget} owner - Al destruirse se desconectan las senales.
 */
function syncWhen(settings, keys, apply, owner) {
    apply();
    const handlerIds = keys.map(key => settings.connect(`changed::${key}`, apply));
    owner.connect('destroy', () => handlerIds.forEach(id => settings.disconnect(id)));
}
