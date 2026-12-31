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

import {_, N_} from '../core/i18n.js';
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
        title: N_('Posicion y tamano'),
        iconName: 'view-fullscreen-symbolic',
        subtitle: N_('Lugar en la pantalla, estilo, tamano de los iconos y monitores'),
        rows: [
            {key: 'dock-position', title: N_('Posicion en la pantalla')},
            {key: 'extend-height', title: N_('Estilo'), preset: 'dockStyle',
                subtitle: N_('Pegado ocupa todo el borde; en bloque queda centrado con esquinas redondeadas')},
            {key: 'dash-max-icon-size', title: N_('Tamano maximo de los iconos'), range: {lower: 16, upper: 128, step: 2}},
            {key: 'icon-size-fixed', title: N_('Tamano de icono fijo'), subtitle: N_('No reducir los iconos cuando no caben')},
            {key: 'height-fraction', title: N_('Longitud maxima'), subtitle: N_('Fraccion del borde (0-1)'),
                range: {lower: 0.1, upper: 1, step: 0.05, digits: 2}},
            {key: 'multi-monitor', title: N_('Mostrar en todos los monitores')},
        ],
    },
    {
        title: N_('Comportamiento'),
        iconName: 'preferences-system-symbolic',
        subtitle: N_('Ocultacion automatica, retardos y acciones al hacer clic'),
        rows: [
            {key: 'dock-fixed', title: N_('Siempre visible'), subtitle: N_('Desactivalo para que se oculte automaticamente')},
            {key: 'autohide', title: N_('Ocultar automaticamente')},
            {key: 'autohide-in-fullscreen', title: N_('Ocultar en pantalla completa')},
            {key: 'intellihide', title: N_('Ocultar solo si una ventana lo tapa')},
            {key: 'intellihide-mode', title: N_('Ventanas que lo ocultan')},
            {key: 'require-pressure-to-show', title: N_('Empujar el borde para mostrarlo')},
            {key: 'pressure-threshold', title: N_('Presion necesaria'), range: {lower: 0, upper: 1000, step: 10}},
            {key: 'show-delay', title: N_('Retardo al mostrar (s)'), range: {lower: 0, upper: 2, step: 0.05, digits: 2}},
            {key: 'hide-delay', title: N_('Retardo al ocultar (s)'), range: {lower: 0, upper: 2, step: 0.05, digits: 2}},
            {key: 'animation-time', title: N_('Duracion de la animacion (s)'),
                range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'click-action', title: N_('Al hacer clic en una aplicacion')},
            {key: 'scroll-action', title: N_('Al girar la rueda sobre una aplicacion')},
            {key: 'show-windows-preview', title: N_('Vista previa de ventanas')},
            {key: 'isolate-workspaces', title: N_('Solo aplicaciones del espacio de trabajo actual')},
            {key: 'isolate-monitors', title: N_('Solo aplicaciones del monitor actual')},
        ],
    },
    {
        title: N_('Apariencia'),
        iconName: 'applications-graphics-symbolic',
        subtitle: N_('Transparencia, color de fondo e indicadores'),
        rows: [
            {key: 'apply-custom-theme', title: N_('Usar el estilo integrado del tema'),
                subtitle: N_('Si esta activo, se ignoran la transparencia y el color de abajo')},
            {key: 'custom-theme-shrink', title: N_('Dock compacto'), subtitle: N_('Reduce el relleno alrededor de los iconos')},
            {key: 'force-straight-corner', title: N_('Esquinas rectas')},
            {key: 'transparency-mode', title: N_('Modo de transparencia')},
            {key: 'background-opacity', title: N_('Opacidad del fondo'), range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'customize-alphas', title: N_('Ajustar la opacidad dinamica'),
                subtitle: N_('Con el modo dinamico: opacidad sin ventanas cerca y con ventanas')},
            {key: 'min-alpha', title: N_('Opacidad minima'), range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'max-alpha', title: N_('Opacidad maxima'), range: {lower: 0, upper: 1, step: 0.05, digits: 2}},
            {key: 'custom-background-color', title: N_('Usar color de fondo propio')},
            {key: 'background-color', title: N_('Color de fondo'), color: true},
            {key: 'running-indicator-style', title: N_('Indicador de aplicaciones abiertas')},
            {key: 'running-indicator-dominant-color', title: N_('Indicador con el color del icono')},
            {key: 'unity-backlit-items', title: N_('Iluminar el fondo de los iconos'), subtitle: N_('Con el color de cada aplicacion')},
        ],
    },
    {
        title: N_('Contenido'),
        iconName: 'view-app-grid-symbolic',
        subtitle: N_('Favoritas, abiertas, papelera, unidades y boton de aplicaciones'),
        rows: [
            {key: 'show-favorites', title: N_('Aplicaciones favoritas')},
            {key: 'show-running', title: N_('Aplicaciones abiertas')},
            {key: 'show-trash', title: N_('Papelera')},
            {key: 'show-mounts', title: N_('Unidades montadas')},
            {key: 'show-show-apps-button', title: N_('Boton de mostrar aplicaciones')},
            {key: 'show-apps-at-top', title: N_('Boton de aplicaciones al principio')},
            {key: 'show-icons-emblems', title: N_('Contadores y emblemas en los iconos')},
        ],
    },
]);

/** Traducciones de los valores de enumerado conocidos; el resto se humaniza. */
const ENUM_LABELS = Object.freeze({
    LEFT: N_('Izquierda'), RIGHT: N_('Derecha'), TOP: N_('Arriba'), BOTTOM: N_('Abajo'),
    DEFAULT: N_('Por defecto'), FIXED: N_('Fija'), DYNAMIC: N_('Dinamica'), ADAPTIVE: N_('Adaptativa'), LEGACY: N_('Clasica'),
    'skip': N_('Nada'), 'minimize': N_('Minimizar'), 'launch': N_('Abrir otra ventana'), 'cycle-windows': N_('Alternar ventanas'),
    'minimize-or-overview': N_('Minimizar o vista general'), 'previews': N_('Vista previa de ventanas'),
    'minimize-or-previews': N_('Minimizar o vista previa'), 'focus-or-previews': N_('Enfocar o vista previa'),
    'focus-minimize-or-previews': N_('Enfocar, minimizar o vista previa'),
    'focus-or-appspread': N_('Enfocar o extender aplicacion'), 'focus-minimize-or-appspread': N_('Enfocar, minimizar o extender'),
    'quit': N_('Cerrar'), 'DOTS': N_('Puntos'), 'SQUARES': N_('Cuadrados'), 'DASHES': N_('Guiones'), 'SEGMENTED': N_('Segmentado'),
    'SOLID': N_('Solido'), 'CILIORA': N_('Ciliora'), 'METRO': N_('Metro'), 'BINARY': N_('Binario'),
    'do-nothing': N_('Nada'), 'switch-workspace': N_('Cambiar de espacio de trabajo'),
    ALL_WINDOWS: N_('Cualquier ventana'), FOCUS_APPLICATION_WINDOWS: N_('Ventanas de la aplicacion activa'),
    MAXIMIZED_WINDOWS: N_('Ventanas maximizadas'), ALWAYS_ON_TOP: N_('Siempre encima'),
});

const DOCK_STYLE_CHOICES = [
    ['docked', N_('Pegado al borde')],
    ['block', N_('En bloque')],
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
    const {key, range, color, preset} = definition;
    const title = _(definition.title);
    const subtitle = _(definition.subtitle ?? '');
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
        tooltip_text: _('Elegir una imagen'),
        valign: Gtk.Align.CENTER,
        css_classes: ['flat'],
    });
    const filter = new Gtk.FileFilter({name: _('Imagenes')});
    filter.add_pixbuf_formats();
    const filters = new Gio.ListStore({item_type: Gtk.FileFilter});
    filters.append(filter);

    button.connect('clicked', () => {
        const dialog = new Gtk.FileDialog({title: _('Icono del boton de aplicaciones'), filters});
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
    const extras = group(_('Bloque flotante y lanzador'),
        _('Los aplica Widget Manager: se pierden al desactivar la extension.'));
    extras.add(spinRow(settings, 'dock-margin', _('Separacion del borde (px)'),
        {lower: 0, upper: MAX_DOCK_MARGIN, step: 1},
        _('0 lo deja pegado. Combinalo con el estilo "En bloque" para un dock flotante')));

    const iconRow = entryRow(settings, 'dock-show-apps-icon',
        _('Icono del boton de aplicaciones (nombre del tema o ruta; vacio = el del tema)'));
    iconRow.add_suffix(imagePickerButton(settings, 'dock-show-apps-icon'));
    extras.add(iconRow);
    return extras;
}

const INDICATOR_SIDE_CHOICES = [
    [HIDDEN_SIDE, N_('No mostrar')],
    ['left', N_('A la izquierda del dock')],
    ['right', N_('A la derecha del dock')],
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
        title: _(title),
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
    const info = group(_('Informacion junto al dock'),
        _('Rellena el hueco a los lados del dock "En bloque" cuando esta abajo. ') +
        _('Tambien se cambia con clic derecho sobre cada isla.'));
    DOCK_INFO_INDICATORS.forEach(indicator => info.add(indicatorSideRow(settings, indicator)));
    info.add(entryRow(settings, 'dock-info-weather-city', _('Ciudad del tiempo (vacio = ubicacion del sistema)')));
    info.add(colorRow(settings, 'dock-info-color', _('Color de fondo')));
    info.add(spinRow(settings, 'dock-info-opacity', _('Opacidad del fondo'), {lower: 0, upper: 1, step: 0.05, digits: 2}));
    info.add(spinRow(settings, 'dock-info-radius', _('Radio de las esquinas'), {lower: 0, upper: 99, step: 1}));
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
        title: _('Mostrar el dock'),
        subtitle: _`Activa la extension del sistema "${extension.name}". Si esta desactivada no se ve ningun dock y los ajustes de abajo no tienen efecto`,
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

    const visibility = group(_('Dock'));
    visibility.add(row);
    return visibility;
}

/**
 * @param {DockSettings} dock
 * @param {object} definition - Elemento de DOCK_GROUPS.
 * @returns {Adw.PreferencesGroup}
 */
function buildDockGroup(dock, definition) {
    const prefsGroup = group(_(definition.title));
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
    const page = new Adw.PreferencesPage({title: _('Dock'), icon_name: 'user-desktop-symbolic'});

    let dock = null;
    try {
        dock = DockSettings.load();
    } catch (error) {
        console.warn(`[widget-manager] No se pudo cargar el esquema del dock: ${error.message}`);
    }
    if (!dock) {
        const missing = group(_('Dock no encontrado'),
            _('No esta instalado el Ubuntu Dock ni Dash to Dock, o su esquema de ajustes no esta disponible.'));
        page.add(missing);
        return page;
    }

    const info = group('',
        _('Estos ajustes son los del propio Ubuntu Dock: se aplican al momento y se mantienen aunque desactives Widget Manager.'));
    page.add(info);

    const visibility = buildVisibilityGroup(page);
    if (visibility)
        page.add(visibility);

    // Una fila por grupo que abre su subpagina, al estilo de ArcMenu. Los
    // grupos sin ninguna clave en el esquema instalado no se muestran.
    const optionsGroup = group(_('Como debe verse y comportarse el dock'));
    for (const definition of DOCK_GROUPS) {
        if (!definition.rows.some(row => dock.has(row.key)))
            continue;
        optionsGroup.add(navigationRow({
            iconName: definition.iconName,
            title: _(definition.title),
            subtitle: _(definition.subtitle),
            buildContent: () => [buildDockGroup(dock, definition)],
        }));
        if (definition === DOCK_GROUPS[0]) {
            optionsGroup.add(navigationRow({
                iconName: 'user-desktop-symbolic',
                title: _('Bloque flotante y lanzador'),
                subtitle: _('Separacion del borde e icono del boton de aplicaciones'),
                buildContent: () => [buildExtrasGroup(settings)],
            }));
            optionsGroup.add(navigationRow({
                iconName: 'utilities-system-monitor-symbolic',
                title: _('Informacion junto al dock'),
                subtitle: _('Tiempo, rendimiento y mas en el hueco a los lados del dock'),
                buildContent: () => [buildDockInfoGroup(settings)],
            }));
        }
    }
    page.add(optionsGroup);
    return page;
}
