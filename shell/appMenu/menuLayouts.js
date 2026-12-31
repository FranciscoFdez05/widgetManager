/**
 * Disenos del menu de aplicaciones.
 *
 * Cada diseno es una especificacion declarativa (`layoutSpec` en
 * core/appMenuModel.js) que dice que partes lleva y donde: cabecera,
 * buscador, barra de iconos, categorias, vista principal, columna derecha y
 * pie. ComposedLayout monta cualquier especificacion, asi que un diseno
 * nuevo es una entrada de datos y no una clase (patron Strategy con
 * composicion: la estrategia es la especificacion).
 *
 * El diseno `runner` (solo buscador) tiene su propia clase porque no tiene
 * vista de navegacion; `overview` no abre menu y lo gestiona el boton.
 */

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {_, N_} from '../../core/i18n.js';
import {fitGridColumns, groupByCategory, searchApps, sortApps} from '../../core/appMenuModel.js';
import {makeBox, makeScrollView} from '../compat.js';
import {
    activatableButton, appGrid, appRow, emptyLabel, iconButton, iconRow, partsBar, partsColumn, partsRail,
    sectionTitle, sessionActions, themedIcon,
} from './menuWidgets.js';

/** Aplicaciones mas usadas que se muestran. */
const MOST_USED_LIMIT = 6;
/** Factor de los iconos de rejilla en los disenos tactiles. */
const LARGE_ICON_FACTOR = 1.5;
const MAX_GRID_ICON_SIZE = 128;
/** Ancho de la celda (stylesheet.css) y separacion entre celdas. */
const TILE_WIDTH = 92;
const TILE_SPACING = 4;
const TILE_PADDING = 28;

/**
 * Entradas fijas de la lista de categorias, antes de las de freedesktop.
 */
const SPECIAL_CATEGORIES = Object.freeze({
    favorites: {label: N_('Favoritos'), icons: ['starred-symbolic', 'emblem-favorite-symbolic']},
    recent: {label: N_('Mas usadas'), icons: ['document-open-recent-symbolic']},
    all: {label: N_('Todas'), icons: ['view-app-grid-symbolic']},
});

/** Pestanas del diseno `tabs`, abajo; la primera vista es la de aplicaciones. */
const TABS = Object.freeze([
    {id: 'favorites', label: N_('Favoritos'), icon: 'starred-symbolic'},
    {id: 'apps', label: N_('Aplicaciones'), icon: 'view-app-grid-symbolic'},
    {id: 'places', label: N_('Lugares'), icon: 'folder-symbolic'},
    {id: 'recent', label: N_('Recientes'), icon: 'document-open-recent-symbolic'},
    {id: 'session', label: N_('Salir'), icon: 'system-shutdown-symbolic'},
]);
const DEFAULT_TAB = 'apps';

/** Primera entrada de las categorias por carpetas: todas las aplicaciones. */
const FOLDERS_HOME = Object.freeze({id: 'all', label: N_('Inicio'), icons: ['user-home-symbolic', 'go-home-symbolic']});

/**
 * @typedef {object} MenuOptions
 * @property {number} width
 * @property {number} height
 * @property {number} gridColumns
 * @property {number} gridIconSize
 * @property {number} listIconSize
 * @property {boolean} showRecent
 * @property {boolean} showQuickLinks
 * @property {boolean} showSession
 * @property {boolean} showUser
 */

/**
 * @typedef {object} LayoutContext
 * @property {import('./appCatalog.js').AppCatalog} catalog
 * @property {MenuOptions} options
 * @property {import('../../core/appMenuModel.js').MenuLayoutSpec} spec
 * @property {() => void} close - Cierra el menu.
 */

class MenuLayout {
    /**
     * @param {LayoutContext} context
     */
    constructor({catalog, options, spec, close}) {
        this._catalog = catalog;
        this._options = options;
        this._spec = spec;
        this._close = close;
        this._apps = [];
        this._results = [];
        this._entry = null;
        this._header = null;
        this._slots = [];
        this.actor = this._build();
    }

    /** @returns {St.Entry | null} Para darle el foco al abrir; null sin buscador. */
    get searchEntry() {
        return this._entry;
    }

    /** Se llama en cada apertura: recarga datos y limpia la busqueda. */
    refresh() {
        this._apps = this._catalog.installed();
        this._entry?.set_text('');
        this._showResults(false);
        // Favoritos, lugares y accesos pueden haber cambiado desde la ultima vez.
        for (const {slot, build} of this._slots) {
            slot.child?.destroy();
            const child = build();
            slot.set_child(child);
            slot.visible = child !== null;
        }
        // Sin partes visibles ni buscador, la cabecera solo dejaria su borde.
        if (this._header)
            this._header.visible = this._header.get_children().some(child => child.visible);
        this._refreshBrowse();
    }

    destroy() {
        this.actor.destroy();
    }

    /**
     * Vista de navegacion propia del diseno.
     *
     * @abstract
     * @returns {Clutter.Actor}
     */
    _buildBrowse() {
        throw new Error('Cada diseno debe implementar _buildBrowse');
    }

    /** @abstract */
    _refreshBrowse() {
        throw new Error('Cada diseno debe implementar _refreshBrowse');
    }

    /**
     * @param {object} record
     */
    _launch(record) {
        this._close();
        this._catalog.launch(record);
    }

    /**
     * @param {import('./appCatalog.js').PlaceRecord} place
     */
    _openPlace(place) {
        this._close();
        this._catalog.openPlace(place);
    }

    /** @returns {import('./menuWidgets.js').PartsContext} */
    _partsContext() {
        return {
            options: this._options,
            catalog: this._catalog,
            launch: record => this._launch(record),
            openPlace: place => this._openPlace(place),
            close: this._close,
        };
    }

    /**
     * @param {Array<object>} records
     * @param {St.BoxLayout} box - Se vacia antes de anadir las filas.
     * @param {string} emptyText
     */
    _fillRows(records, box, emptyText) {
        box.destroy_all_children();
        if (records.length === 0) {
            if (emptyText)
                box.add_child(emptyLabel(emptyText));
            return;
        }
        for (const record of records)
            box.add_child(appRow(record, this._options.listIconSize, item => this._launch(item)));
    }

    /**
     * Hueco que se rellena en cada apertura.
     *
     * @param {() => (Clutter.Actor | null)} build
     * @param {object} [params] - Propiedades del St.Bin.
     * @returns {St.Bin}
     */
    _slot(build, params = {}) {
        const slot = new St.Bin({x_expand: true, ...params});
        this._slots.push({slot, build});
        return slot;
    }

    /** @returns {St.BoxLayout} */
    _build() {
        const spec = this._spec;
        const context = this._partsContext();
        const root = makeBox(false, {style_class: 'wm-app-menu-root'});
        root.set_size(this._options.width, this._options.height);

        if (spec.rail)
            root.add_child(this._slot(() => partsRail(spec.rail, context), {x_expand: false, y_expand: true}));
        if (spec.column && spec.columnSide === 'left')
            root.add_child(this._columnSlot(context));
        root.add_child(this._buildCenter(context));
        if (spec.column && spec.columnSide === 'right')
            root.add_child(this._columnSlot(context));
        return root;
    }

    /**
     * @param {import('./menuWidgets.js').PartsContext} context
     * @returns {St.Bin}
     */
    _columnSlot(context) {
        const styleClass = this._spec.columnSide === 'left' ? 'wm-app-menu-column wm-app-menu-column-left' : 'wm-app-menu-column';
        return this._slot(() => partsColumn(this._spec.column, context, styleClass), {x_expand: false, y_expand: true});
    }

    /**
     * Zona central: cabecera, buscador, navegacion o resultados y pie.
     *
     * @param {import('./menuWidgets.js').PartsContext} context
     * @returns {St.BoxLayout}
     */
    _buildCenter(context) {
        const spec = this._spec;
        const center = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-app-menu-center'});
        if (spec.search !== 'none')
            this._entry = this._buildSearch();
        if (spec.header || spec.search === 'header')
            center.add_child(this._buildHeader(context));
        if (spec.search === 'top')
            center.add_child(this._searchRow(context));

        // Navegacion y resultados se superponen y se alterna su visibilidad.
        const body = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
        this._browse = this._buildBrowse();
        this._resultsBox = makeBox(true, {style_class: 'wm-app-menu-list'});
        this._resultsView = makeScrollView(this._resultsBox, {x_expand: true, y_expand: true, visible: false});
        body.add_child(this._browse);
        body.add_child(this._resultsView);
        center.add_child(body);

        if (spec.search === 'bottom')
            center.add_child(this._searchRow(context));
        if (spec.footer)
            center.add_child(this._slot(() => partsBar(spec.footer, context, 'wm-app-menu-footer')));
        return center;
    }

    /**
     * Cabecera con sus partes y, si el diseno lo pide, el buscador a la derecha.
     *
     * @param {import('./menuWidgets.js').PartsContext} context
     * @returns {St.BoxLayout}
     */
    _buildHeader(context) {
        const spec = this._spec;
        const hero = spec.header?.includes('avatar');
        const header = makeBox(false, {style_class: hero ? 'wm-app-menu-header wm-app-menu-header-hero' : 'wm-app-menu-header'});
        if (spec.header) {
            header.add_child(this._slot(() => partsBar(spec.header, context, 'wm-app-menu-parts-bar'),
                {x_expand: spec.search !== 'header', y_align: Clutter.ActorAlign.CENTER}));
        }
        if (spec.search === 'header')
            header.add_child(this._entry);
        this._header = header;
        return header;
    }

    /**
     * @param {import('./menuWidgets.js').PartsContext} context
     * @returns {Clutter.Actor} El buscador, con sus botones al lado si los hay.
     */
    _searchRow(context) {
        if (!this._spec.searchParts)
            return this._entry;
        const row = makeBox(false, {style_class: 'wm-app-menu-search-row'});
        row.add_child(this._entry);
        row.add_child(this._slot(() => partsBar(this._spec.searchParts, context, 'wm-app-menu-parts-bar'),
            {x_expand: false, y_align: Clutter.ActorAlign.CENTER}));
        return row;
    }

    /** @returns {St.Entry} */
    _buildSearch() {
        const entry = new St.Entry({
            style_class: 'wm-app-menu-search',
            hint_text: _('Buscar aplicaciones...'),
            can_focus: true,
            x_expand: true,
            primary_icon: new St.Icon({icon_name: 'edit-find-symbolic', style_class: 'wm-app-menu-search-icon'}),
        });
        entry.clutter_text.connect('text-changed', () => this._onQueryChanged());
        entry.clutter_text.connect('activate', () => {
            if (this._results.length > 0)
                this._launch(this._results[0]);
        });
        return entry;
    }

    _onQueryChanged() {
        const query = this._entry.get_text();
        this._results = searchApps(this._apps, query);
        this._showResults(query.trim().length > 0);
        if (this._resultsView.visible)
            this._fillRows(this._results, this._resultsBox, _('Sin resultados'));
    }

    /**
     * @param {boolean} visible
     */
    _showResults(visible) {
        this._resultsView.visible = visible;
        this._browse.visible = !visible;
    }

    /**
     * Titulo de seccion con un enlace a la derecha.
     *
     * @param {string} title
     * @param {string} actionLabel
     * @param {() => void} onAction
     * @returns {St.BoxLayout}
     */
    _sectionHeader(title, actionLabel, onAction) {
        const header = makeBox(false, {style_class: 'wm-app-menu-section-header'});
        const titleLabel = sectionTitle(title);
        titleLabel.x_expand = true;
        header.add_child(titleLabel);
        const action = activatableButton(new St.Label({text: actionLabel}), 'wm-app-menu-link', onAction, actionLabel);
        action.x_expand = false;
        header.add_child(action);
        return header;
    }
}

/**
 * Monta cualquier diseno a partir de su especificacion.
 */
class ComposedLayout extends MenuLayout {
    _buildBrowse() {
        const spec = this._spec;
        this._gridIconSize = spec.largeIcons
            ? Math.min(MAX_GRID_ICON_SIZE, Math.round(this._options.gridIconSize * LARGE_ICON_FACTOR))
            : this._options.gridIconSize;
        const tileWidth = Math.max(TILE_WIDTH, this._gridIconSize + TILE_PADDING) + TILE_SPACING;
        this._columns = fitGridColumns(spec, this._options.width, this._options.gridColumns, tileWidth);

        const browse = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-app-menu-browse'});
        if (spec.viewToggle)
            browse.add_child(this._buildViewToggle());

        const side = spec.categories?.side;
        if (side === 'top')
            browse.add_child(this._buildCategoryStrip('wm-app-menu-chips'));

        const row = makeBox(false, {x_expand: true, y_expand: true, style_class: 'wm-app-menu-columns'});
        if (side === 'left')
            row.add_child(this._buildSidebar());
        this._contentBox = makeBox(true, {style_class: 'wm-app-menu-list'});
        row.add_child(makeScrollView(this._contentBox, {x_expand: true, y_expand: true}));
        if (spec.main === 'tiles') {
            this._tilesBox = makeBox(true, {style_class: 'wm-app-menu-list'});
            row.add_child(makeScrollView(this._tilesBox, {x_expand: true, y_expand: true}));
        }
        if (side === 'right')
            row.add_child(this._buildSidebar());
        browse.add_child(row);

        if (side === 'bottom')
            browse.add_child(this._buildCategoryStrip('wm-app-menu-tabs'));
        if (spec.main === 'tabs')
            browse.add_child(this._buildTabBar());
        return browse;
    }

    /**
     * Fila de categorias con desplazamiento horizontal (arriba o abajo).
     *
     * @param {string} styleClass
     * @returns {St.ScrollView}
     */
    _buildCategoryStrip(styleClass) {
        this._categoriesBox = makeBox(false, {style_class: styleClass});
        return makeScrollView(this._categoriesBox, {
            x_expand: true,
            hscrollbar_policy: St.PolicyType.AUTOMATIC,
            vscrollbar_policy: St.PolicyType.NEVER,
        });
    }

    /** @returns {Clutter.Actor} Categorias laterales, con sus partes debajo si las hay. */
    _buildSidebar() {
        const iconsOnly = this._spec.categories.style === 'icon';
        this._categoriesBox = makeBox(true, {style_class: 'wm-app-menu-categories'});
        const scroll = makeScrollView(this._categoriesBox, {
            y_expand: true,
            style_class: iconsOnly ? 'wm-app-menu-icon-sidebar' : 'wm-app-menu-sidebar',
        });
        if (!this._spec.sidebarParts) {
            this._sidebar = scroll;
            return scroll;
        }
        this._sidebar = makeBox(true, {y_expand: true, style_class: 'wm-app-menu-sidebar-box'});
        this._sidebar.add_child(scroll);
        this._sidebar.add_child(this._slot(
            () => partsColumn(this._spec.sidebarParts, this._partsContext(), 'wm-app-menu-sidebar-parts'),
            {x_expand: true, y_expand: false}));
        return this._sidebar;
    }

    /** @returns {St.BoxLayout} Botones para alternar rejilla y categorias. */
    _buildViewToggle() {
        const bar = makeBox(false, {style_class: 'wm-app-menu-toggle-bar'});
        bar.add_child(new St.Widget({x_expand: true}));
        this._modeButtons = new Map([
            ['grid', iconButton('view-grid-symbolic', _('Rejilla'), () => this._setMode('grid'))],
            ['categories', iconButton('view-list-symbolic', _('Categorias'), () => this._setMode('categories'))],
        ]);
        this._modeButtons.forEach(button => bar.add_child(button));
        return bar;
    }

    /** @returns {St.BoxLayout} */
    _buildTabBar() {
        const bar = makeBox(false, {style_class: 'wm-app-menu-tabs'});
        this._tabButtons = new Map();
        for (const tab of TABS) {
            const button = activatableButton(stackedContent(new St.Icon({icon_name: tab.icon, icon_size: 16}), _(tab.label)), 'wm-app-menu-tab', () => {
                this._tab = tab.id;
                this._drillId = null;
                this._render();
            }, _(tab.label));
            this._tabButtons.set(tab.id, button);
            bar.add_child(button);
        }
        return bar;
    }

    _refreshBrowse() {
        this._homeView = 'home';
        this._drillId = null;
        this._tab = DEFAULT_TAB;
        this._mode = 'grid';
        if (this._spec.categories || this._spec.main === 'tabs') {
            this._categories = this._buildCategoryList();
            if (!this._categories.some(category => category.id === this._selectedId))
                this._selectedId = this._categories[0]?.id ?? null;
        }
        if (this._categoriesBox)
            this._fillCategoryButtons();
        this._render();
    }

    /**
     * @param {'grid' | 'categories'} mode
     */
    _setMode(mode) {
        this._mode = mode;
        this._render();
    }

    _fillCategoryButtons() {
        const {side, style, hover} = this._spec.categories;
        const styleClass = {top: 'wm-app-menu-chip', bottom: 'wm-app-menu-tab'}[side] ?? 'wm-app-menu-category';
        this._categoriesBox.destroy_all_children();
        this._categoryButtons = new Map();
        for (const category of this._categories) {
            const button = activatableButton(categoryContent(category, style, side), styleClass,
                () => this._select(category.id), category.label);
            if (side === 'top' || side === 'bottom' || style === 'icon')
                button.x_expand = false;
            if (hover) {
                button.connect('notify::hover', () => {
                    if (button.hover && this._selectedId !== category.id)
                        this._select(category.id);
                });
            }
            this._categoryButtons.set(category.id, button);
            this._categoriesBox.add_child(button);
        }
    }

    /**
     * @returns {Array<{id: string, label: string, icons: Array<string>, apps: Array<object>}>}
     */
    _buildCategoryList() {
        if (this._spec.categories?.source === 'folders') {
            const {folders} = this._catalog.appFolders();
            return [
                {...FOLDERS_HOME, label: _(FOLDERS_HOME.label), apps: sortApps(this._apps)},
                ...folders.map(folder => ({id: `folder:${folder.id}`, label: folder.name, icons: ['folder-symbolic'], apps: folder.apps})),
            ];
        }
        const special = id => ({id, ...SPECIAL_CATEGORIES[id], label: _(SPECIAL_CATEGORIES[id].label)});
        const list = [{...special('favorites'), apps: this._catalog.favorites()}];
        if (this._options.showRecent)
            list.push({...special('recent'), apps: this._catalog.mostUsed(MOST_USED_LIMIT)});
        list.push({...special('all'), apps: sortApps(this._apps)});
        return list.concat(groupByCategory(this._apps).map(category => ({...category, label: _(category.label)})));
    }

    /**
     * @param {string} id
     */
    _select(id) {
        this._selectedId = id;
        this._render();
    }

    /**
     * @param {string | null} id - Categoria abierta; null vuelve a la lista.
     */
    _drill(id) {
        this._drillId = id;
        this._render();
    }

    /**
     * Marca el boton elegido de un grupo.
     *
     * @param {Map<string, St.Button> | undefined} buttons
     * @param {string} selectedId
     */
    _markChecked(buttons, selectedId) {
        for (const [id, button] of buttons ?? []) {
            if (id === selectedId)
                button.add_style_pseudo_class('checked');
            else
                button.remove_style_pseudo_class('checked');
        }
    }

    _render() {
        this._contentBox.destroy_all_children();
        this._tilesBox?.destroy_all_children();
        this._markChecked(this._categoryButtons, this._selectedId);
        this._markChecked(this._modeButtons, this._mode);
        this._markChecked(this._tabButtons, this._tab);

        const side = this._spec.categories?.side;
        const showCategories = Boolean(side) && side !== 'drill' && (!this._spec.viewToggle || this._mode === 'categories');
        if (this._sidebar)
            this._sidebar.visible = showCategories;

        if (side === 'drill')
            this._renderDrill();
        else if (showCategories)
            this._renderCategory();
        else
            this._renderMain();
    }

    /** Lista de categorias con flecha o, si hay una abierta, sus aplicaciones. */
    _renderDrill() {
        const open = this._categories.find(category => category.id === this._drillId);
        if (open) {
            this._contentBox.add_child(this._sectionHeader(open.label, _('Volver'), () => this._drill(null)));
            this._addRows(open.apps, _('No hay aplicaciones'));
            return;
        }
        const iconSize = this._options.listIconSize;
        for (const category of this._categories) {
            const box = makeBox(false, {style_class: 'wm-app-menu-row-box'});
            box.add_child(themedIcon(category.icons, iconSize));
            box.add_child(new St.Label({text: category.label, y_align: Clutter.ActorAlign.CENTER, x_expand: true}));
            box.add_child(new St.Icon({icon_name: 'go-next-symbolic', icon_size: 12}));
            this._contentBox.add_child(activatableButton(box, 'wm-app-menu-row', () => this._drill(category.id), category.label));
        }
    }

    _renderCategory() {
        const apps = this._categories.find(item => item.id === this._selectedId)?.apps ?? [];
        // En el modo categorias del conmutador la lista se lee mejor que la rejilla.
        if (this._spec.main === 'grid' && !this._spec.viewToggle)
            this._addGrid(apps, _('No hay aplicaciones'));
        else
            this._addRows(apps, _('No hay aplicaciones'));
    }

    _renderMain() {
        switch (this._spec.main) {
        case 'grid':
            this._addGrid(sortApps(this._apps), _('No hay aplicaciones'));
            break;
        case 'home':
            this._renderHome(true);
            break;
        case 'pinned':
            this._renderHome(false);
            break;
        case 'sections':
            this._renderSections();
            break;
        case 'tiles':
            this._renderTiles();
            break;
        case 'tabs':
            this._renderTab();
            break;
        default:
            this._addRows(sortApps(this._apps), _('No hay aplicaciones'));
        }
    }

    /**
     * Inicio con las ancladas en rejilla y la lista completa a un clic.
     *
     * @param {boolean} withRecent - Anade las mas usadas en dos columnas.
     */
    _renderHome(withRecent) {
        if (this._homeView === 'all') {
            this._contentBox.add_child(this._sectionHeader(_('Todas las aplicaciones'), _('Volver'), () => this._showHome('home')));
            this._addRows(sortApps(this._apps), _('No hay aplicaciones'));
            return;
        }
        this._contentBox.add_child(this._sectionHeader(_('Ancladas'), _('Todas las aplicaciones'), () => this._showHome('all')));
        this._addGrid(this._catalog.favorites(), _('Anade favoritos desde el dock'));

        if (withRecent && this._options.showRecent) {
            this._contentBox.add_child(sectionTitle(_('Mas usadas')));
            this._addTwoColumns(this._catalog.mostUsed(MOST_USED_LIMIT), _('Todavia no hay datos de uso'));
        }
    }

    /**
     * @param {'home' | 'all'} view
     */
    _showHome(view) {
        this._homeView = view;
        this._render();
    }

    _renderSections() {
        const sections = [[_('Favoritos'), this._catalog.favorites()]];
        if (this._options.showRecent)
            sections.push([_('Mas usadas'), this._catalog.mostUsed(MOST_USED_LIMIT)]);
        sections.push([_('Todas'), sortApps(this._apps)]);

        for (const [title, records] of sections) {
            if (records.length === 0)
                continue;
            this._contentBox.add_child(sectionTitle(title));
            this._addRows(records, '');
        }
    }

    /** Lista completa a la izquierda y mosaico de ancladas a la derecha. */
    _renderTiles() {
        this._addRows(sortApps(this._apps), _('No hay aplicaciones'));
        this._tilesBox.add_child(sectionTitle(_('Ancladas')));
        const favorites = this._catalog.favorites();
        if (favorites.length === 0)
            this._tilesBox.add_child(emptyLabel(_('Anade favoritos desde el dock')));
        else
            this._tilesBox.add_child(this._grid(favorites));
    }

    _renderTab() {
        const iconSize = this._options.listIconSize;
        switch (this._tab) {
        case 'apps':
            this._renderDrill();
            break;
        case 'places':
            for (const place of this._catalog.places())
                this._contentBox.add_child(iconRow(place.icon, place.label, iconSize, () => this._openPlace(place)));
            break;
        case 'recent':
            this._addRows(this._catalog.mostUsed(MOST_USED_LIMIT), _('Todavia no hay datos de uso'));
            break;
        case 'session':
            for (const action of sessionActions()) {
                this._contentBox.add_child(iconRow(action.icon, action.label, iconSize, () => {
                    this._close();
                    action.run();
                }));
            }
            break;
        default:
            this._addGrid(this._catalog.favorites(), _('Anade favoritos desde el dock'));
        }
    }

    /**
     * @param {Array<object>} records
     * @param {string} emptyText - Vacio para no mostrar nada.
     */
    _addRows(records, emptyText) {
        const box = makeBox(true, {style_class: 'wm-app-menu-list'});
        this._fillRows(records, box, emptyText);
        this._contentBox.add_child(box);
    }

    /**
     * Filas repartidas en dos columnas, de izquierda a derecha.
     *
     * @param {Array<object>} records
     * @param {string} emptyText
     */
    _addTwoColumns(records, emptyText) {
        if (records.length === 0) {
            this._contentBox.add_child(emptyLabel(emptyText));
            return;
        }
        const row = makeBox(false, {style_class: 'wm-app-menu-columns'});
        for (const parity of [0, 1]) {
            const box = makeBox(true, {style_class: 'wm-app-menu-list', x_expand: true});
            this._fillRows(records.filter((_, index) => index % 2 === parity), box, '');
            row.add_child(box);
        }
        this._contentBox.add_child(row);
    }

    /**
     * @param {Array<object>} records
     * @param {string} emptyText
     */
    _addGrid(records, emptyText) {
        if (records.length === 0) {
            if (emptyText)
                this._contentBox.add_child(emptyLabel(emptyText));
            return;
        }
        this._contentBox.add_child(this._grid(records));
    }

    /**
     * @param {Array<object>} records
     * @returns {St.BoxLayout}
     */
    _grid(records) {
        return appGrid(records, {
            columns: this._columns,
            iconSize: this._gridIconSize,
            onActivate: record => this._launch(record),
        });
    }
}

/**
 * @param {St.Icon} icon
 * @param {string} label
 * @returns {St.BoxLayout} Icono con el texto debajo (pestanas y barras inferiores).
 */
function stackedContent(icon, label) {
    const box = makeBox(true, {style_class: 'wm-app-menu-tab-box'});
    icon.x_align = Clutter.ActorAlign.CENTER;
    box.add_child(icon);
    box.add_child(new St.Label({text: label, x_align: Clutter.ActorAlign.CENTER}));
    return box;
}

/**
 * Contenido del boton de una categoria segun el estilo del diseno.
 *
 * @param {{label: string, icons: Array<string>}} category
 * @param {'label' | 'icon' | 'icon-label'} style
 * @param {string} side
 * @returns {Clutter.Actor}
 */
function categoryContent(category, style, side) {
    if (style === 'icon')
        return themedIcon(category.icons, 20);
    if (style === 'label')
        return new St.Label({text: category.label, y_align: Clutter.ActorAlign.CENTER});
    if (side === 'bottom')
        return stackedContent(themedIcon(category.icons, 20), category.label);
    const box = makeBox(false, {style_class: 'wm-app-menu-row-box'});
    box.add_child(themedIcon(category.icons, 16));
    box.add_child(new St.Label({text: category.label, y_align: Clutter.ActorAlign.CENTER, x_expand: true}));
    return box;
}

/**
 * Solo buscador: la lista de resultados crece al escribir, hasta la altura
 * configurada.
 */
class RunnerLayout extends MenuLayout {
    _build() {
        const root = super._build();
        root.set_size(this._options.width, -1);
        root.add_style_class_name('wm-app-menu-runner');
        this._resultsView.set_style(`max-height: ${this._options.height}px;`);
        return root;
    }

    _buildBrowse() {
        return new St.Widget({visible: false});
    }

    _refreshBrowse() {
        // Sin navegacion: solo hay resultados mientras se escribe.
    }

    /**
     * @param {boolean} visible
     */
    _showResults(visible) {
        this._resultsView.visible = visible;
        this._browse.visible = false;
    }
}

/**
 * Factory de disenos.
 *
 * @param {LayoutContext} context - `spec.kind` decide la clase; `overview`
 *     no tiene menu y no debe llegar aqui.
 * @returns {MenuLayout}
 * @throws {RangeError} Si se pide el diseno `overview`.
 */
export function createMenuLayout(context) {
    if (context.spec.kind === 'overview')
        throw new RangeError('El diseno overview no tiene menu propio');
    const LayoutClass = context.spec.kind === 'runner' ? RunnerLayout : ComposedLayout;
    return new LayoutClass(context);
}
