/**
 * Disenos del menu de aplicaciones (patron Strategy).
 *
 * Todos comparten buscador, resultados y barra inferior (MenuLayout); cada
 * diseno solo define la vista de navegacion que se ve sin buscar:
 * - classic: categorias a la izquierda y aplicaciones a la derecha.
 * - grid: ancladas en rejilla y mas usadas, con acceso a la lista completa.
 * - compact: una sola lista con favoritos, mas usadas y todas.
 */

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import {groupByCategory, searchApps, sortApps} from '../../core/appMenuModel.js';
import {makeBox, makeScrollView} from '../compat.js';
import {activatableButton, appGrid, appRow, emptyLabel, footerBar, sectionTitle} from './menuWidgets.js';

/** Aplicaciones mas usadas que se muestran. */
const MOST_USED_LIMIT = 6;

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
 * @property {() => void} close - Cierra el menu.
 */

class MenuLayout {
    /**
     * @param {LayoutContext} context
     */
    constructor({catalog, options, close}) {
        this._catalog = catalog;
        this._options = options;
        this._close = close;
        this._apps = [];
        this._results = [];
        this.actor = this._build();
    }

    /** @returns {St.Entry} Para darle el foco al abrir el menu. */
    get searchEntry() {
        return this._entry;
    }

    /** Se llama en cada apertura: recarga datos y limpia la busqueda. */
    refresh() {
        this._apps = this._catalog.installed();
        this._entry.set_text('');
        this._showResults(false);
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
     * @param {Array<object>} records
     * @param {St.BoxLayout} box - Se vacia antes de anadir las filas.
     * @param {string} emptyText
     */
    _fillRows(records, box, emptyText) {
        box.destroy_all_children();
        if (records.length === 0) {
            box.add_child(emptyLabel(emptyText));
            return;
        }
        for (const record of records)
            box.add_child(appRow(record, this._options.listIconSize, item => this._launch(item)));
    }

    /** @returns {St.BoxLayout} */
    _build() {
        const root = makeBox(true, {style_class: 'wm-app-menu-root'});
        root.set_size(this._options.width, this._options.height);

        this._entry = new St.Entry({
            style_class: 'wm-app-menu-search',
            hint_text: 'Buscar aplicaciones...',
            can_focus: true,
            x_expand: true,
            primary_icon: new St.Icon({icon_name: 'edit-find-symbolic', style_class: 'wm-app-menu-search-icon'}),
        });
        this._entry.clutter_text.connect('text-changed', () => this._onQueryChanged());
        this._entry.clutter_text.connect('activate', () => {
            if (this._results.length > 0)
                this._launch(this._results[0]);
        });
        root.add_child(this._entry);

        // Navegacion y resultados se superponen y se alterna su visibilidad.
        const body = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
        this._browse = this._buildBrowse();
        this._resultsBox = makeBox(true, {style_class: 'wm-app-menu-list'});
        this._resultsView = makeScrollView(this._resultsBox, {x_expand: true, y_expand: true, visible: false});
        body.add_child(this._browse);
        body.add_child(this._resultsView);
        root.add_child(body);

        const footer = footerBar({
            showUser: this._options.showUser,
            quickLinks: this._options.showQuickLinks ? this._catalog.quickLinks() : [],
            showSession: this._options.showSession,
            onLaunch: record => this._launch(record),
            close: this._close,
        });
        if (footer)
            root.add_child(footer);
        return root;
    }

    _onQueryChanged() {
        const query = this._entry.get_text();
        this._results = searchApps(this._apps, query);
        this._showResults(query.trim().length > 0);
        if (this._resultsView.visible)
            this._fillRows(this._results, this._resultsBox, 'Sin resultados');
    }

    /**
     * @param {boolean} visible
     */
    _showResults(visible) {
        this._resultsView.visible = visible;
        this._browse.visible = !visible;
    }
}

class ClassicLayout extends MenuLayout {
    _buildBrowse() {
        const browse = makeBox(false, {x_expand: true, y_expand: true, style_class: 'wm-app-menu-columns'});
        this._categoriesBox = makeBox(true, {style_class: 'wm-app-menu-categories'});
        this._appsBox = makeBox(true, {style_class: 'wm-app-menu-list'});
        browse.add_child(makeScrollView(this._categoriesBox, {y_expand: true, style_class: 'wm-app-menu-sidebar'}));
        browse.add_child(makeScrollView(this._appsBox, {x_expand: true, y_expand: true}));
        this._selectedId = 'favorites';
        return browse;
    }

    _refreshBrowse() {
        this._categories = this._buildCategoryList();
        if (!this._categories.some(category => category.id === this._selectedId))
            this._selectedId = this._categories[0].id;

        this._categoriesBox.destroy_all_children();
        this._categoryButtons = new Map();
        for (const category of this._categories) {
            const label = new St.Label({text: category.label, y_align: Clutter.ActorAlign.CENTER});
            const button = activatableButton(label, 'wm-app-menu-category', () => this._select(category.id), category.label);
            this._categoryButtons.set(category.id, button);
            this._categoriesBox.add_child(button);
        }
        this._select(this._selectedId);
    }

    /**
     * @returns {Array<{id: string, label: string, apps: Array<object>}>}
     */
    _buildCategoryList() {
        const list = [{id: 'favorites', label: 'Favoritos', apps: this._catalog.favorites()}];
        if (this._options.showRecent)
            list.push({id: 'recent', label: 'Mas usadas', apps: this._catalog.mostUsed(MOST_USED_LIMIT)});
        list.push({id: 'all', label: 'Todas', apps: sortApps(this._apps)});
        return list.concat(groupByCategory(this._apps));
    }

    /**
     * @param {string} id
     */
    _select(id) {
        this._selectedId = id;
        for (const [categoryId, button] of this._categoryButtons) {
            if (categoryId === id)
                button.add_style_pseudo_class('checked');
            else
                button.remove_style_pseudo_class('checked');
        }
        const category = this._categories.find(item => item.id === id);
        this._fillRows(category?.apps ?? [], this._appsBox, 'No hay aplicaciones');
    }
}

class GridLayout extends MenuLayout {
    _buildBrowse() {
        this._contentBox = makeBox(true, {style_class: 'wm-app-menu-list'});
        this._showAll = false;
        return makeScrollView(this._contentBox, {x_expand: true, y_expand: true});
    }

    _refreshBrowse() {
        this._showAll = false;
        this._render();
    }

    _render() {
        this._contentBox.destroy_all_children();
        if (this._showAll)
            this._renderAll();
        else
            this._renderHome();
    }

    _renderHome() {
        this._contentBox.add_child(this._sectionHeader('Ancladas', 'Todas las aplicaciones', true));
        const favorites = this._catalog.favorites();
        if (favorites.length > 0) {
            this._contentBox.add_child(appGrid(favorites, {
                columns: this._options.gridColumns,
                iconSize: this._options.gridIconSize,
                onActivate: record => this._launch(record),
            }));
        } else {
            this._contentBox.add_child(emptyLabel('Anade favoritos desde el dock'));
        }

        if (this._options.showRecent) {
            this._contentBox.add_child(sectionTitle('Mas usadas'));
            const recentBox = makeBox(true);
            this._fillRows(this._catalog.mostUsed(MOST_USED_LIMIT), recentBox, 'Todavia no hay datos de uso');
            this._contentBox.add_child(recentBox);
        }
    }

    _renderAll() {
        this._contentBox.add_child(this._sectionHeader('Todas las aplicaciones', 'Volver', false));
        const listBox = makeBox(true);
        this._fillRows(sortApps(this._apps), listBox, 'No hay aplicaciones');
        this._contentBox.add_child(listBox);
    }

    /**
     * @param {string} title
     * @param {string} actionLabel
     * @param {boolean} showAll - Vista a la que lleva el boton.
     * @returns {St.BoxLayout}
     */
    _sectionHeader(title, actionLabel, showAll) {
        const header = makeBox(false, {style_class: 'wm-app-menu-section-header'});
        const titleLabel = sectionTitle(title);
        titleLabel.x_expand = true;
        header.add_child(titleLabel);
        const action = activatableButton(new St.Label({text: actionLabel}), 'wm-app-menu-link', () => {
            this._showAll = showAll;
            this._render();
        }, actionLabel);
        action.x_expand = false;
        header.add_child(action);
        return header;
    }
}

class CompactLayout extends MenuLayout {
    _buildBrowse() {
        this._contentBox = makeBox(true, {style_class: 'wm-app-menu-list'});
        return makeScrollView(this._contentBox, {x_expand: true, y_expand: true});
    }

    _refreshBrowse() {
        this._contentBox.destroy_all_children();
        const sections = [['Favoritos', this._catalog.favorites()]];
        if (this._options.showRecent)
            sections.push(['Mas usadas', this._catalog.mostUsed(MOST_USED_LIMIT)]);
        sections.push(['Todas', sortApps(this._apps)]);

        for (const [title, records] of sections) {
            if (records.length === 0)
                continue;
            this._contentBox.add_child(sectionTitle(title));
            const box = makeBox(true);
            this._fillRows(records, box, '');
            this._contentBox.add_child(box);
        }
    }
}

const LAYOUT_CLASSES = Object.freeze({
    classic: ClassicLayout,
    grid: GridLayout,
    compact: CompactLayout,
});

/**
 * Factory de disenos.
 *
 * @param {string} name - `classic`, `grid` o `compact`; otro valor usa `classic`.
 * @param {LayoutContext} context
 * @returns {MenuLayout}
 */
export function createMenuLayout(name, context) {
    const LayoutClass = LAYOUT_CLASSES[name] ?? ClassicLayout;
    return new LayoutClass(context);
}
