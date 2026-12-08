/**
 * Pagina "Dock": edita los ajustes del Ubuntu Dock / Dash to Dock.
 *
 * Solo se muestran las opciones que existen en el esquema instalado; el
 * tipo de cada fila (interruptor, numero, lista, color) se deduce del tipo
 * de la clave. La separacion del borde y el icono del lanzador no existen en
 * el dock: se guardan en los ajustes de la extension (shell/dockController.js).
 */

import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {
    DOCK_INFO_INDICATORS, HIDDEN_SIDE, indicatorSide, normalizeSides, setIndicatorSide,
} from '../core/dockInfoModel.js';
import {MAX_DOCK_MARGIN} from '../core/dockStyles.js';
import {DockExtension} from './dockExtension.js';
import {DockSettings} from './dockSettings.js';
import {choiceRow, colorRow, entryRow, group, navigationRow, spinRow, switchRow} from './rows.js';

/**
 * Definicion de las filas. `range` solo se usa en claves numericas y
 * `preset` marca filas compuestas que escriben varias claves a la vez.
 * Cada grupo se abre como subpagina con su `iconName` y `subtitle`.
 */
const DOCK_GROUPS = Object.freeze([
    {
        title: 'Posicion y tamano',
        iconName: 'view-fullscreen-symbolic',
        subtitle: 'Lugar en la pantalla, estilo, tamano de los iconos y monitores',
        rows: [
            {key: 'dock-position', title: 'Posicion en la pantalla'},
            {key: 'extend-height', title: 'Estilo', preset: 'dockStyle',
                subtitle: 'Pegado ocupa todo el borde; en bloque queda centrado con esquinas redondeadas'},
            {key: 'dash-max-icon-size', title: 'Tamano maximo de los iconos', range: {lower: 16, upper: 128, step: 2}},
            {key: 'icon-size-fixed', title: 'Tamano de icono fijo', subtitle: 'No reducir los iconos cuando no caben'},
            {key: 'height-fraction', title: 'Longitud maxima', subtitle: 'Fraccion del borde (0-1)',
                range: {lower: 0.1, upper: 1, step: 0.05, digits: 2}},
            {key: 'multi-monitor', title: 'Mostrar en todos los monitores'},
        ],
    },
    {
        title: 'Comportamiento',
        iconName: 'preferences-system-symbolic',
        subtitle: 'Ocultacion automatica, retardos y acciones al hacer clic',
        rows: [
            {key: 'dock-fixed', title: 'Siempre visible', subtitle: 'Desactivalo para que se oculte automaticamente'},
            {key: 'autohide', title: 'Ocultar automaticamente'},
            {key: 'autohide-in-fullscreen', title: 'Ocultar en pantalla completa'},
            {key: 'intellihide', title: 'Ocultar solo si una ventana lo tapa'},
            {key: 'intellihide-mode', title: 'Ventanas que lo ocultan'},
            {key: 'require-pressure-to-show', title: 'Empujar el borde para mostrarlo'},
            {key: 'pressure-threshold', title: 'Presion necesaria', range: {lower: 0, upper: 1000, step: 10}},
            {key: 'show-delay', title: 'Retardo al mostrar (s)', range: {lower: 0, upper: 2, step: 0.05, digits: 2}},
            {key: 'hide-delay', title: 'Retardo al ocultar (s)', range: {lower: 0, upper: 2, step: 0.05, digits: 2}},
            {key: 'animation-time', title: 'Duracion de la animacion (s)',
                range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'click-action', title: 'Al hacer clic en una aplicacion'},
            {key: 'scroll-action', title: 'Al girar la rueda sobre una aplicacion'},
            {key: 'show-windows-preview', title: 'Vista previa de ventanas'},
            {key: 'isolate-workspaces', title: 'Solo aplicaciones del espacio de trabajo actual'},
            {key: 'isolate-monitors', title: 'Solo aplicaciones del monitor actual'},
        ],
    },
    {
        title: 'Apariencia',
        iconName: 'applications-graphics-symbolic',
        subtitle: 'Transparencia, color de fondo e indicadores',
        rows: [
            {key: 'apply-custom-theme', title: 'Usar el estilo integrado del tema',
                subtitle: 'Si esta activo, se ignoran la transparencia y el color de abajo'},
            {key: 'custom-theme-shrink', title: 'Dock compacto', subtitle: 'Reduce el relleno alrededor de los iconos'},
            {key: 'force-straight-corner', title: 'Esquinas rectas'},
            {key: 'transparency-mode', title: 'Modo de transparencia'},
            {key: 'background-opacity', title: 'Opacidad del fondo', range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'customize-alphas', title: 'Ajustar la opacidad dinamica',
                subtitle: 'Con el modo dinamico: opacidad sin ventanas cerca y con ventanas'},
            {key: 'min-alpha', title: 'Opacidad minima', range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'max-alpha', title: 'Opacidad maxima', range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'custom-background-color', title: 'Usar color de fondo propio'},
            {key: 'background-color', title: 'Color de fondo', color: true},
            {key: 'running-indicator-style', title: 'Indicador de aplicaciones abiertas'},
            {key: 'running-indicator-dominant-color', title: 'Indicador con el color del icono'},
            {key: 'unity-backlit-items', title: 'Iluminar el fondo de los iconos', subtitle: 'Con el color de cada aplicacion'},
        ],
    },
    {
        title: 'Contenido',
        iconName: 'view-app-grid-symbolic',
        subtitle: 'Favoritas, abiertas, papelera, unidades y boton de aplicaciones',
        rows: [
            {key: 'show-favorites', title: 'Aplicaciones favoritas'},
            {key: 'show-running', title: 'Aplicaciones abiertas'},
            {key: 'show-trash', title: 'Papelera'},
            {key: 'show-mounts', title: 'Unidades montadas'},
            {key: 'show-show-apps-button', title: 'Boton de mostrar aplicaciones'},
            {key: 'show-apps-at-top', title: 'Boton de aplicaciones al principio'},
            {key: 'show-icons-emblems', title: 'Contadores y emblemas en los iconos'},
        ],
    },
]);

/** Traducciones de los valores de enumerado conocidos; el resto se humaniza. */
const ENUM_LABELS = Object.freeze({
    LEFT: 'Izquierda', RIGHT: 'Derecha', TOP: 'Arriba', BOTTOM: 'Abajo',
    DEFAULT: 'Por defecto', FIXED: 'Fija', DYNAMIC: 'Dinamica', ADAPTIVE: 'Adaptativa', LEGACY: 'Clasica',
    'skip': 'Nada', 'minimize': 'Minimizar', 'launch': 'Abrir otra ventana', 'cycle-windows': 'Alternar ventanas',
    'minimize-or-overview': 'Minimizar o vista general', 'previews': 'Vista previa de ventanas',
    'minimize-or-previews': 'Minimizar o vista previa', 'focus-or-previews': 'Enfocar o vista previa',
    'focus-minimize-or-previews': 'Enfocar, minimizar o vista previa',
    'focus-or-appspread': 'Enfocar o extender aplicacion', 'focus-minimize-or-appspread': 'Enfocar, minimizar o extender',
    'quit': 'Cerrar', 'DOTS': 'Puntos', 'SQUARES': 'Cuadrados', 'DASHES': 'Guiones', 'SEGMENTED': 'Segmentado',
    'SOLID': 'Solido', 'CILIORA': 'Ciliora', 'METRO': 'Metro', 'BINARY': 'Binario',
    'do-nothing': 'Nada', 'switch-workspace': 'Cambiar de espacio de trabajo',
    ALL_WINDOWS: 'Cualquier ventana', FOCUS_APPLICATION_WINDOWS: 'Ventanas de la aplicacion activa',
    MAXIMIZED_WINDOWS: 'Ventanas maximizadas', ALWAYS_ON_TOP: 'Siempre encima',
});

const DOCK_STYLE_CHOICES = [
    ['docked', 'Pegado al borde'],
    ['block', 'En bloque'],
];

/**
 * @param {string} value
 * @returns {string}
 */
function enumLabel(value) {
    if (ENUM_LABELS[value])
        return ENUM_LABELS[value];
    const words = value.replace(/[-_]/g, ' ').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Selector "pegado / en bloque". Pegado activa el modo panel con esquinas
 * rectas; en bloque lo desactiva y deja las esquinas redondeadas del tema.
 *
 * @param {DockSettings} dock
 * @param {string} title
 * @param {string} subtitle
 * @returns {Adw.ComboRow}
 */
function buildDockStyleRow(dock, title, subtitle) {
    const settings = dock.settings;
    const hasCorners = dock.has('force-straight-corner');
    return choiceRow({
        settings,
        key: 'extend-height',
        title,
        subtitle,
        choices: DOCK_STYLE_CHOICES,
        read: () => (settings.get_boolean('extend-height') ? 'docked' : 'block'),
        write: value => {
            const docked = value === 'docked';
            settings.set_boolean('extend-height', docked);
            if (hasCorners)
                settings.set_boolean('force-straight-corner', docked);
        },
    });
}

/**
 * @param {DockSettings} dock
 * @param {object} definition
 * @returns {Adw.PreferencesRow | null} Null si la clave no existe o su tipo no esta soportado.
 */
function buildDockRow(dock, definition) {
    const {key, title, subtitle = '', range, color, preset} = definition;
    if (!dock.has(key))
        return null;
    if (preset === 'dockStyle')
        return buildDockStyleRow(dock, title, subtitle);

    const settings = dock.settings;
    const enumValues = dock.enumValues(key);
    if (enumValues.length > 0) {
        return choiceRow({
            settings,
            key,
            title,
            subtitle,
            choices: enumValues.map(value => [value, enumLabel(value)]),
            read: () => settings.get_string(key),
            write: value => settings.set_string(key, value),
        });
    }

    switch (dock.typeOf(key)) {
    case 'b':
        return switchRow(settings, key, title, subtitle);
    case 'i':
    case 'd':
        return range ? spinRow(settings, key, title, range, subtitle) : null;
    case 's':
        return color ? colorRow(settings, key, title, subtitle) : null;
    default:
        return null;
    }
}

/**
 * Boton que abre un selector de imagenes y guarda la ruta elegida.
 *
 * @param {Gio.Settings} settings
 * @param {string} key - Clave de texto donde se guarda la ruta.
 * @returns {Gtk.Button}
 */
function imagePickerButton(settings, key) {
    const button = new Gtk.Button({
        icon_name: 'document-open-symbolic',
        tooltip_text: 'Elegir una imagen',
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
    });
    const filter = new Gtk.FileFilter({name: 'Imagenes'});
    filter.add_pixbuf_formats();
    const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
    filters.append(filter);

    button.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({title: 'Icono del boton de aplicaciones', filters});
        dialog.open(button.get_root(), null, (_dialog, result) => {
            try {
                const path = dialog.open_finish(result)?.get_path();
                if (path)
                    settings.set_string(key, path);
            } catch (error) {
                // Cerrar el dialogo sin elegir nada tambien llega como error.
                if (!error.matches?.(Gtk.DialogError, Gtk.DialogError.DISMISSED))
                    console.warn(`[widget-manager] No se pudo elegir la imagen: ${error.message}`);
            }
        });
    });
    return button;
}

/**
 * Opciones que el Ubuntu Dock no tiene y que aplica Widget Manager.
 *
 * @param {Gio.Settings} settings - Ajustes de la extension.
 * @returns {Adw.PreferencesGroup}
 */
function buildExtrasGroup(settings) {
    const extras = group('Bloque flotante y lanzador',
        'Los aplica Widget Manager: se pierden al desactivar la extension.');
    extras.add(spinRow(settings, 'dock-margin', 'Separacion del borde (px)',
        {lower: 0, upper: MAX_DOCK_MARGIN, step: 1},
        '0 lo deja pegado. Combinalo con el estilo "En bloque" para un dock flotante'));

    const iconRow = entryRow(settings, 'dock-show-apps-icon',
        'Icono del boton de aplicaciones (nombre del tema o ruta; vacio = el del tema)');
    iconRow.add_suffix(imagePickerButton(settings, 'dock-show-apps-icon'));
    extras.add(iconRow);
    return extras;
}

const INDICATOR_SIDE_CHOICES = [
    [HIDDEN_SIDE, 'No mostrar'],
    ['left', 'A la izquierda del dock'],
    ['right', 'A la derecha del dock'],
];

/**
 * @param {Gio.Settings} settings
 * @returns {{left: Array<string>, right: Array<string>}}
 */
function readSides(settings) {
    return normalizeSides({
        left: settings.get_strv('dock-info-left'),
        right: settings.get_strv('dock-info-right'),
    });
}

/**
 * Selector de lado de un indicador. Escucha tambien `dock-info-right`
 * porque choiceRow solo vigila una clave y el lado puede cambiarse desde
 * el menu de la isla con las preferencias abiertas.
 *
 * @param {Gio.Settings} settings
 * @param {{id: string, title: string}} indicator
 * @returns {Adw.ComboRow}
 */
function indicatorSideRow(settings, {id, title}) {
    const read = () => indicatorSide(readSides(settings), id);
    const row = choiceRow({
        settings,
        key: 'dock-info-left',
        title,
        choices: INDICATOR_SIDE_CHOICES,
        read,
        write: side => {
            const next = setIndicatorSide(readSides(settings), id, side);
            settings.set_strv('dock-info-left', next.left);
            settings.set_strv('dock-info-right', next.right);
        },
    });
    const handlerId = settings.connect('changed::dock-info-right', () => {
        const index = INDICATOR_SIDE_CHOICES.findIndex(([value]) => value === read());
        if (index >= 0 && row.selected !== index)
            row.selected = index;
    });
    row.connect('destroy', () => settings.disconnect(handlerId));
    return row;
}

/**
 * Indicadores que Widget Manager pone en el hueco a los lados del dock.
 *
 * @param {Gio.Settings} settings - Ajustes de la extension.
 * @returns {Adw.PreferencesGroup}
 */
function buildDockInfoGroup(settings) {
    const info = group('Informacion junto al dock',
        'Rellena el hueco a los lados del dock "En bloque" cuando esta abajo. ' +
        'Tambien se cambia con clic derecho sobre cada isla.');
    DOCK_INFO_INDICATORS.forEach(indicator => info.add(indicatorSideRow(settings, indicator)));
    info.add(entryRow(settings, 'dock-info-weather-city', 'Ciudad del tiempo (vacio = ubicacion del sistema)'));
    info.add(colorRow(settings, 'dock-info-color', 'Color de fondo'));
    info.add(spinRow(settings, 'dock-info-opacity', 'Opacidad del fondo', {lower: 0, upper: 1, step: 0.05, digits: 2}));
    info.add(spinRow(settings, 'dock-info-radius', 'Radio de las esquinas', {lower: 0, upper: 99, step: 1}));
    return info;
}

/**
 * Interruptor que activa o desactiva la extension del dock en GNOME Shell,
 * para recuperarlo si se ha desactivado desde la aplicacion Extensiones.
 *
 * @param {Adw.PreferencesPage} page - Se deja de escuchar al destruirla.
 * @returns {Adw.PreferencesGroup | null} Null si no se puede consultar GNOME Shell o no hay dock.
 */
function buildVisibilityGroup(page) {
    let extension = null;
    try {
        extension = DockExtension.find();
    } catch (error) {
        console.warn(`[widget-manager] No se pudo consultar el estado del dock: ${error.message}`);
    }
    if (!extension)
        return null;

    const row = new Adw.SwitchRow({
        title: 'Mostrar el dock',
        subtitle: `Activa la extension del sistema "${extension.name}". Si esta desactivada no se ve ningun dock y los ajustes de abajo no tienen efecto`,
        active: extension.active,
        sensitive: extension.canChange,
    });

    // Evita reenviar a GNOME Shell el estado que acaba de llegar de el.
    let syncing = false;
    const showState = active => {
        syncing = true;
        row.active = active;
        syncing = false;
    };
    row.connect('notify::active', () => {
        if (syncing || row.active === extension.active)
            return;
        extension.setActive(row.active).then(accepted => {
            if (!accepted)
                showState(extension.active);
        });
    });
    const unwatch = extension.watch(showState);
    page.connect('destroy', unwatch);

    const visibility = group('Dock');
    visibility.add(row);
    return visibility;
}

/**
 * @param {DockSettings} dock
 * @param {object} definition - Elemento de DOCK_GROUPS.
 * @returns {Adw.PreferencesGroup}
 */
function buildDockGroup(dock, definition) {
    const prefsGroup = group(definition.title);
    definition.rows
        .map(row => buildDockRow(dock, row))
        .filter(Boolean)
        .forEach(row => prefsGroup.add(row));
    return prefsGroup;
}

/**
 * @param {Gio.Settings} settings - Ajustes de la extension.
 * @returns {Adw.PreferencesPage}
 */
export function buildDockPage(settings) {
    const page = new Adw.PreferencesPage({title: 'Dock', icon_name: 'user-desktop-symbolic'});

    let dock = null;
    try {
        dock = DockSettings.load();
    } catch (error) {
        console.warn(`[widget-manager] No se pudo cargar el esquema del dock: ${error.message}`);
    }
    if (!dock) {
        const missing = group('Dock no encontrado',
            'No esta instalado el Ubuntu Dock ni Dash to Dock, o su esquema de ajustes no esta disponible.');
        page.add(missing);
        return page;
    }

    const info = group('',
        'Estos ajustes son los del propio Ubuntu Dock: se aplican al momento y se mantienen aunque desactives Widget Manager.');
    page.add(info);

    const visibility = buildVisibilityGroup(page);
    if (visibility)
        page.add(visibility);

    // Una fila por grupo que abre su subpagina, al estilo de ArcMenu. Los
    // grupos sin ninguna clave en el esquema instalado no se muestran.
    const optionsGroup = group('Como debe verse y comportarse el dock');
    for (const definition of DOCK_GROUPS) {
        if (!definition.rows.some(row => dock.has(row.key)))
            continue;
        optionsGroup.add(navigationRow({
            iconName: definition.iconName,
            title: definition.title,
            subtitle: definition.subtitle,
            buildContent: () => [buildDockGroup(dock, definition)],
        }));
        if (definition === DOCK_GROUPS[0]) {
            optionsGroup.add(navigationRow({
                iconName: 'user-desktop-symbolic',
                title: 'Bloque flotante y lanzador',
                subtitle: 'Separacion del borde e icono del boton de aplicaciones',
                buildContent: () => [buildExtrasGroup(settings)],
            }));
            optionsGroup.add(navigationRow({
                iconName: 'utilities-system-monitor-symbolic',
                title: 'Informacion junto al dock',
                subtitle: 'Tiempo, rendimiento y mas en el hueco a los lados del dock',
                buildContent: () => [buildDockInfoGroup(settings)],
            }));
        }
    }
    page.add(optionsGroup);
    return page;
}
