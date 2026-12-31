/**
 * Pagina "Widgets": anadir widgets (desplegable de tipo y modelo) y
 * quitarlos, modelo, tarjeta, configuracion y estilo propio de cada widget,
 * modo de colocacion, acciones globales sobre la disposicion y perfiles.
 */

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';

import {_, N_} from '../core/i18n.js';
import {PLACEMENT_MODES, resolvePlacementMode} from '../core/freePlacement.js';
import {addWidgetInFreeSlot, applyGlobalAction} from '../core/layoutActions.js';
import {removeWidget, replaceWidgets, updateWidget} from '../core/layoutModel.js';
import {LayoutStore} from '../core/layoutStore.js';
import {MonitorStore} from '../core/monitorStore.js';
import {widgetVariantSketch} from '../core/previewSketches.js';
import {readTheme} from '../core/theme.js';
import {CARD_STYLES, getWidgetType, resolveVariant, WIDGET_TYPES} from '../core/widgetCatalog.js';
import {InterfaceTheme} from '../shell/interfaceTheme.js';
import {ProfileRulesGroup} from './profileRulesGroup.js';
import {ProfilesGroup} from './profilesGroup.js';
import {choiceRow, group} from './rows.js';
import {SketchGallery} from './sketchGallery.js';

const GLOBAL_ACTION_BUTTONS = [
    ['autoArrange', N_('Auto-ordenar'), N_('Recoloca todos los widgets en filas, sin huecos')],
    ['compactUp', N_('Compactar hacia arriba'), N_('Sube cada widget hasta el primer hueco de su columna')],
    ['alignAllRows', N_('Alinear filas'), N_('Iguala el borde superior de los widgets que comparten fila')],
];
const DEFAULT_STYLE = {cardOpacity: 0.85, cornerRadius: 18};
/** Claves de color cuyos cambios obligan a redibujar los bocetos. */
const PALETTE_KEYS = ['theme-mode', 'card-color', 'foreground-color', 'accent-color'];
const CATALOG_TILE = {width: 150, height: 100};
const VARIANT_TILE = {width: 130, height: 90};
const TYPES_PAGE = 'types';
const VARIANTS_PAGE_PREFIX = 'variants-';
const PLACEMENT_CHOICES = [
    [PLACEMENT_MODES.GRID, N_('Rejilla')],
    [PLACEMENT_MODES.FREE, N_('Libre')],
];

export class WidgetsPageController {
    /**
     * @param {Gio.Settings} settings
     * @param {Adw.PreferencesWindow} window - Para mostrar avisos.
     */
    constructor(settings, window) {
        this._settings = settings;
        this._window = window;
        this._store = new LayoutStore(settings);
        // Anadir y ordenar trabajan sobre la rejilla del monitor principal,
        // que es la unica cuyo tamano publica la shell.
        const mainMonitor = () => settings.get_int('active-monitor-index');
        this._mainStore = {
            update: transform => new MonitorStore(this._store, mainMonitor(), mainMonitor).update(transform),
        };
        this._interfaceTheme = new InterfaceTheme();
        this._listRows = [];
        this._structureSignature = '';

        this.page = new Adw.PreferencesPage({title: _('Widgets'), icon_name: 'view-grid-symbolic'});
        this.page.add(this._buildAddGroup());
        this._listGroup = group(_('Widgets en el escritorio'));
        this.page.add(this._listGroup);
        this.page.add(this._buildActionsGroup());
        this.page.add(new ProfilesGroup(settings, this._store, window).group);
        this.page.add(new ProfileRulesGroup(settings, window).group);

        this._refreshList();
        const handlerId = this._store.connectChanged(() => this._refreshList());
        const modeHandlerId = settings.connect('changed::placement-mode', () => this._refreshList());
        this.page.connect('destroy', () => {
            this._store.disconnect(handlerId);
            settings.disconnect(modeHandlerId);
        });
    }

    /** @returns {boolean} */
    _isFree() {
        return resolvePlacementMode(this._settings.get_string('placement-mode')) === PLACEMENT_MODES.FREE;
    }

    /** @returns {{cols: number, rows: number} | null} Null si la extension no esta activa. */
    _gridSize() {
        const cols = this._settings.get_int('grid-columns');
        const rows = this._settings.get_int('grid-rows');
        if (cols > 0 && rows > 0)
            return {cols, rows};
        this._toast(_('Activa la extension para que calcule la rejilla del escritorio'));
        return null;
    }

    /**
     * @param {string} message
     */
    _toast(message) {
        this._window.add_toast(new Adw.Toast({title: message, timeout: 3}));
    }

    /** @returns {import('./sketchView.js').SketchPalette} Colores del tema de los widgets. */
    _palette() {
        const theme = readTheme(this._settings, this._interfaceTheme.read());
        return {background: theme.cardColor, foreground: theme.foregroundColor, accent: theme.accentColor};
    }

    /**
     * Desplegable "Anadir widget", cerrado al abrir la pagina. Dentro hay
     * dos pasos en un Gtk.Stack: la galeria de tipos y, al pulsar uno, la
     * de sus modelos; pulsar un modelo anade el widget con ese modelo.
     *
     * @returns {Adw.PreferencesGroup}
     */
    _buildAddGroup() {
        const addGroup = new Adw.PreferencesGroup();
        const expander = new Adw.ExpanderRow({
            title: _('Anadir widget'),
            subtitle: _('Elige un tipo y despues su modelo'),
        });
        this._addStack = new Gtk.Stack({
            transition_type: Gtk.StackTransitionType.SLIDE_LEFT_RIGHT,
            vhomogeneous: false,
            interpolate_size: true,
        });
        const typesGallery = new SketchGallery({
            items: WIDGET_TYPES.map(({type, name, variants}) => ({
                id: type,
                label: `${_(name)}\n${_`${variants.length} modelos`}`,
                sketch: widgetVariantSketch(type),
            })),
            getPalette: () => this._palette(),
            tileSize: CATALOG_TILE,
            onChoose: type => this._showVariantsToAdd(type),
            watch: {settings: this._settings, keys: PALETTE_KEYS},
        });
        this._addStack.add_named(typesGallery.widget, TYPES_PAGE);
        expander.add_row(this._addStack);
        // Al cerrar el desplegable se vuelve a la lista de tipos.
        expander.connect('notify::expanded', () => {
            if (!expander.expanded)
                this._addStack.visible_child_name = TYPES_PAGE;
        });
        addGroup.add(expander);
        return addGroup;
    }

    /**
     * Muestra los modelos de un tipo para anadirlo. Cada pagina se crea la
     * primera vez que se abre: once galerias con todos sus bocetos al
     * abrir la ventana serian decenas de areas de dibujo sin usar.
     *
     * @param {string} type
     */
    _showVariantsToAdd(type) {
        const pageName = `${VARIANTS_PAGE_PREFIX}${type}`;
        if (!this._addStack.get_child_by_name(pageName))
            this._addStack.add_named(this._buildVariantsToAdd(getWidgetType(type)), pageName);
        this._addStack.visible_child_name = pageName;
    }

    /**
     * @param {import('../core/widgetCatalog.js').WidgetType} widgetType
     * @returns {Gtk.Box} Cabecera con boton Volver y galeria de modelos.
     */
    _buildVariantsToAdd(widgetType) {
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, margin_top: 8, margin_start: 8, margin_end: 8});
        const header = new Gtk.Box({spacing: 8});
        const backButton = new Gtk.Button({
            icon_name: 'go-previous-symbolic',
            tooltip_text: _('Volver a los tipos'),
            css_classes: ['flat'],
        });
        backButton.connect('clicked', () => {
            this._addStack.visible_child_name = TYPES_PAGE;
        });
        header.append(backButton);
        header.append(new Gtk.Label({
            label: _`${_(widgetType.name)}: pulsa un modelo para anadirlo`,
            xalign: 0,
            css_classes: ['heading'],
        }));
        box.append(header);

        const gallery = new SketchGallery({
            items: widgetType.variants.map(({id, name}) => ({id, label: _(name), sketch: widgetVariantSketch(widgetType.type, id)})),
            getPalette: () => this._palette(),
            tileSize: CATALOG_TILE,
            onChoose: variant => this._addWidget(widgetType.type, variant),
            watch: {settings: this._settings, keys: PALETTE_KEYS},
        });
        box.append(gallery.widget);
        return box;
    }

    /**
     * @param {string} type
     * @param {string} variant
     */
    _addWidget(type, variant) {
        const grid = this._gridSize();
        if (!grid)
            return;
        let added = false;
        this._mainStore.update(layout => {
            const result = addWidgetInFreeSlot(layout, type, grid.cols, grid.rows, undefined, variant);
            added = result.added;
            return result.layout;
        });
        if (!added) {
            this._toast(_('No queda sitio libre en la rejilla para ese widget'));
            return;
        }
        const variantName = getWidgetType(type).variants.find(candidate => candidate.id === variant)?.name ?? '';
        this._toast(_`${_(getWidgetType(type).name)} (${_(variantName)}) anadido al escritorio`);
    }

    /** @returns {Adw.PreferencesGroup} */
    _buildActionsGroup() {
        const actionsGroup = group(_('Organizar'),
            _('En modo edicion (pagina General o su atajo) arrastra un widget para moverlo y su esquina inferior derecha para cambiar el tamano. Su menu permite cambiar el modelo y la tarjeta.'));
        actionsGroup.add(choiceRow({
            settings: this._settings,
            key: 'placement-mode',
            title: _('Colocacion'),
            subtitle: _('Rejilla: los widgets encajan en celdas sin solaparse. Libre: se colocan al pixel donde los sueltes y pueden solaparse'),
            choices: PLACEMENT_CHOICES,
            read: () => resolvePlacementMode(this._settings.get_string('placement-mode')),
            write: value => this._settings.set_string('placement-mode', value),
        }));

        // Las acciones globales trabajan sobre celdas: en modo libre no aplican.
        const gridRows = [];
        const syncSensitivity = () => gridRows.forEach(row => {
            row.sensitive = !this._isFree();
        });
        for (const [name, title, subtitle] of GLOBAL_ACTION_BUTTONS) {
            const row = new Adw.ActionRow({title: _(title), subtitle: _(subtitle)});
            const button = new Gtk.Button({label: _('Aplicar'), valign: Gtk.Align.CENTER});
            button.connect('clicked', () => {
                const grid = this._gridSize();
                if (grid)
                    this._mainStore.update(layout => applyGlobalAction(layout, name, grid.cols, grid.rows));
            });
            row.add_suffix(button);
            row.activatable_widget = button;
            actionsGroup.add(row);
            gridRows.push(row);
        }
        syncSensitivity();
        const handlerId = this._settings.connect('changed::placement-mode', syncSensitivity);
        actionsGroup.connect('destroy', () => this._settings.disconnect(handlerId));
        return actionsGroup;
    }

    /**
     * Rehace la lista solo si cambian los widgets o su posicion: los cambios
     * de estilo hechos desde esta misma lista no deben recrear las filas (se
     * perderia el foco del control que se esta usando).
     */
    _refreshList() {
        const layout = this._store.load();
        const signature = JSON.stringify([
            this._isFree(),
            layout.widgets.map(({id, type, col, row, w, h, free, monitor}) => [id, type, col, row, w, h, free, monitor]),
        ]);
        if (signature === this._structureSignature)
            return;
        this._structureSignature = signature;

        this._listRows.forEach(row => this._listGroup.remove(row));
        this._listRows = layout.widgets.map(entry => this._buildWidgetRow(entry));
        this._listRows.forEach(row => this._listGroup.add(row));
    }

    /**
     * @param {import('../core/layoutModel.js').WidgetEntry} entry
     * @returns {Adw.ExpanderRow}
     */
    _buildWidgetRow(entry) {
        const widgetType = getWidgetType(entry.type);
        const row = new Adw.ExpanderRow({
            title: _(widgetType.name),
            subtitle: entry.monitor === undefined
                ? this._positionText(entry)
                : _`Monitor ${entry.monitor + 1} - ${this._positionText(entry)}`,
        });

        const removeButton = new Gtk.Button({
            icon_name: 'user-trash-symbolic',
            valign: Gtk.Align.CENTER,
            tooltip_text: _('Eliminar'),
            css_classes: ['flat'],
        });
        removeButton.connect('clicked', () => this._store.update(layout => removeWidget(layout, entry.id)));
        row.add_suffix(removeButton);

        const hasOwnStyle = Object.keys(entry.style).length > 0;
        const ownStyleRow = new Adw.SwitchRow({title: _('Estilo propio'), active: hasOwnStyle});
        const opacityRow = this._styleSpin(entry, 'cardOpacity', _('Opacidad del fondo'),
            {lower: 0, upper: 1, step: 0.05, digits: 2});
        const radiusRow = this._styleSpin(entry, 'cornerRadius', _('Radio de las esquinas (px)'),
            {lower: 0, upper: 64, step: 2, digits: 0});
        opacityRow.sensitive = hasOwnStyle;
        radiusRow.sensitive = hasOwnStyle;

        ownStyleRow.connect('notify::active', () => {
            const active = ownStyleRow.active;
            opacityRow.sensitive = active;
            radiusRow.sensitive = active;
            this._store.update(layout => active
                ? updateWidget(layout, entry.id, {style: {cardOpacity: opacityRow.value, cornerRadius: radiusRow.value}})
                : clearStyle(layout, entry.id));
        });

        row.add_row(this._buildVariantGallery(entry, widgetType));
        row.add_row(this._entryChoiceRow(entry, 'cardStyle', _('Tarjeta'), CARD_STYLES));

        for (const field of widgetType.configFields)
            row.add_row(this._buildConfigRow(entry, field));

        row.add_row(ownStyleRow);
        row.add_row(opacityRow);
        row.add_row(radiusRow);
        return row;
    }

    /**
     * @param {import('../core/layoutModel.js').WidgetEntry} entry
     * @returns {string} Posicion y tamano en el modo de colocacion actual.
     */
    _positionText(entry) {
        if (this._isFree() && entry.free) {
            const {x, y, width, height} = entry.free;
            return _`Libre: ${x}, ${y} px - ${width}x${height} px`;
        }
        if (this._isFree())
            return _('Libre: donde estaba en la rejilla (muevelo para fijar su posicion)');
        return _`Columna ${entry.col + 1}, fila ${entry.row + 1} - ${entry.w}x${entry.h} celdas`;
    }

    /**
     * Galeria con un boceto de cada modelo del widget.
     *
     * @param {import('../core/layoutModel.js').WidgetEntry} entry
     * @param {import('../core/widgetCatalog.js').WidgetType} widgetType
     * @returns {Gtk.Box} Titulo y galeria.
     */
    _buildVariantGallery(entry, widgetType) {
        const gallery = new SketchGallery({
            items: widgetType.variants.map(({id, name}) => ({id, label: _(name), sketch: widgetVariantSketch(entry.type, id)})),
            getPalette: () => this._palette(),
            tileSize: VARIANT_TILE,
            selected: resolveVariant(entry.type, entry.variant),
            onChoose: variant => this._store.update(layout => updateWidget(layout, entry.id, {variant})),
            watch: {settings: this._settings, keys: PALETTE_KEYS},
        });
        const box = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, margin_top: 8, margin_start: 12, margin_end: 12});
        box.append(new Gtk.Label({label: _('Modelo'), xalign: 0}));
        box.append(gallery.widget);
        return box;
    }

    /**
     * Desplegable para un campo de primer nivel del widget (la tarjeta).
     *
     * @param {import('../core/layoutModel.js').WidgetEntry} entry
     * @param {'variant' | 'cardStyle'} key
     * @param {string} title
     * @param {ReadonlyArray<[string, string]>} choices - Pares [valor, etiqueta].
     * @returns {Adw.ComboRow}
     */
    _entryChoiceRow(entry, key, title, choices) {
        const row = new Adw.ComboRow({
            title,
            model: Gtk.StringList.new(choices.map(([, label]) => _(label))),
        });
        row.selected = Math.max(0, choices.findIndex(([value]) => value === entry[key]));
        row.connect('notify::selected', () => {
            const choice = choices[row.selected];
            if (choice)
                this._store.update(layout => updateWidget(layout, entry.id, {[key]: choice[0]}));
        });
        return row;
    }

    /**
     * Fila de un campo de configuracion del widget, segun su tipo. Los
     * textos se guardan al pulsar Aplicar (no en cada tecla) porque cada
     * guardado recrea el widget en el escritorio y puede lanzar peticiones.
     *
     * @param {import('../core/layoutModel.js').WidgetEntry} entry
     * @param {import('../core/widgetCatalog.js').ConfigField} field
     * @returns {Adw.PreferencesRow}
     */
    _buildConfigRow(entry, field) {
        const save = value => this._store.update(
            layout => updateWidget(layout, entry.id, {config: {[field.key]: value}}));
        const current = entry.config[field.key];

        switch (field.type) {
        case 'boolean': {
            const row = new Adw.SwitchRow({title: _(field.label), active: Boolean(current)});
            row.connect('notify::active', () => save(row.active));
            return row;
        }
        case 'number': {
            const row = new Adw.SpinRow({
                title: _(field.label),
                adjustment: new Gtk.Adjustment({
                    lower: field.min,
                    upper: field.max,
                    step_increment: field.step,
                    page_increment: field.step * 10,
                }),
            });
            row.value = Number(current) || field.min;
            row.connect('notify::value', () => save(row.value));
            return row;
        }
        case 'choice': {
            const row = new Adw.ComboRow({
                title: _(field.label),
                model: Gtk.StringList.new(field.choices.map(([, label]) => _(label))),
            });
            row.selected = Math.max(0, field.choices.findIndex(([value]) => value === current));
            row.connect('notify::selected', () => save(field.choices[row.selected][0]));
            return row;
        }
        default: {
            const row = new Adw.EntryRow({
                title: _(field.label),
                text: String(current ?? ''),
                show_apply_button: true,
                tooltip_text: _(field.hint ?? ''),
            });
            row.connect('apply', () => save(row.text.trim()));
            return row;
        }
        }
    }

    /**
     * @param {import('../core/layoutModel.js').WidgetEntry} entry
     * @param {'cardOpacity' | 'cornerRadius'} styleKey
     * @param {string} title
     * @param {{lower: number, upper: number, step: number, digits: number}} range
     * @returns {Adw.SpinRow}
     */
    _styleSpin(entry, styleKey, title, {lower, upper, step, digits}) {
        const spin = new Adw.SpinRow({
            title,
            digits,
            adjustment: new Gtk.Adjustment({lower, upper, step_increment: step, page_increment: step * 10}),
        });
        spin.value = entry.style[styleKey] ?? DEFAULT_STYLE[styleKey];
        spin.connect('notify::value', () => {
            if (spin.sensitive)
                this._store.update(layout => updateWidget(layout, entry.id, {style: {[styleKey]: spin.value}}));
        });
        return spin;
    }
}

/**
 * @param {import('../core/layoutModel.js').Layout} layout
 * @param {string} id
 * @returns {import('../core/layoutModel.js').Layout}
 */
function clearStyle(layout, id) {
    return replaceWidgets(layout, layout.widgets.map(widget => (widget.id === id ? {...widget, style: {}} : widget)));
}
