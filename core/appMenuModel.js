/**
 * Modelo del menu de aplicaciones: categorias, busqueda y agrupacion.
 *
 * Modulo puro: trabaja con registros planos `{id, name, categories,
 * keywords, description}` para poder probarse sin GNOME Shell.
 */

/**
 * Disenos agrupados como en la galeria de preferencias. Los grupos siguen
 * la clasificacion de ArcMenu, del que solo se toma la idea de cada diseno.
 */
export const MENU_LAYOUT_GROUPS = Object.freeze([
    {id: 'traditional', label: 'Tradicionales',
        layouts: ['classic', 'sidebar-places', 'categories-right', 'categories-hover', 'rail-categories', 'header-categories']},
    {id: 'modern', label: 'Modernos',
        layouts: ['grid', 'pinned-list', 'header-grid', 'rail-grid', 'tabs', 'folders', 'two-column', 'sleek',
            'icon-categories', 'dash', 'rail-list-tiles', 'zest']},
    {id: 'touch', label: 'Tactiles', layouts: ['centered-grid', 'paged-grid']},
    {id: 'launcher', label: 'Lanzadores', layouts: ['overview', 'runner']},
    {id: 'alternative', label: 'Alternativos', layouts: ['raven', 'compact']},
]);

/** Disenos de menu disponibles (los usa tambien el esquema de ajustes). */
export const MENU_LAYOUTS = Object.freeze(MENU_LAYOUT_GROUPS.flatMap(group => group.layouts));

/**
 * @typedef {'user' | 'favorites' | 'places' | 'quicklinks' | 'session'} MenuPart
 *
 * @typedef {object} MenuLayoutSpec
 * @property {'composed' | 'overview' | 'runner'} kind - `overview` no abre menu
 *     propio; `runner` es solo un buscador.
 * @property {'top' | 'bottom' | 'none'} search - Sitio del buscador.
 * @property {Array<MenuPart> | null} header - Cabecera sobre el buscador.
 * @property {Array<MenuPart> | null} rail - Barra de iconos a la izquierda.
 * @property {{side: 'left' | 'right' | 'top', style: 'label' | 'icon', hover: boolean} | null} categories
 * @property {'list' | 'grid' | 'home' | 'sections' | 'pinned-list' | 'tiles' | 'folders' | 'tabs'} main -
 *     Con categorias, `list` y `grid` muestran la categoria elegida; sin
 *     ellas, todas las aplicaciones.
 * @property {Array<MenuPart> | null} column - Columna a la derecha.
 * @property {Array<MenuPart> | null} footer - Barra inferior.
 * @property {boolean} viewToggle - Botones para alternar rejilla y categorias.
 * @property {boolean} largeIcons - Iconos de rejilla un 50 % mayores.
 * @property {'menu' | 'side' | 'centered'} geometry - `side` ocupa toda la
 *     altura; `centered` se abre en el centro de la barra.
 */

/** @type {MenuLayoutSpec} */
const BASE_SPEC = Object.freeze({
    kind: 'composed',
    search: 'top',
    header: null,
    rail: null,
    categories: null,
    main: 'list',
    column: null,
    footer: ['user', 'quicklinks', 'session'],
    viewToggle: false,
    largeIcons: false,
    geometry: 'menu',
});

const LEFT_LABELS = Object.freeze({side: 'left', style: 'label', hover: false});
const LEFT_ICONS = Object.freeze({side: 'left', style: 'icon', hover: false});
const RIGHT_LABELS = Object.freeze({side: 'right', style: 'label', hover: false});

/**
 * Lo que cambia cada diseno respecto a BASE_SPEC. Las equivalencias con
 * ArcMenu estan en el README.
 */
const LAYOUT_OVERRIDES = Object.freeze({
    'classic': {categories: LEFT_LABELS},
    'sidebar-places': {categories: LEFT_LABELS, column: ['user', 'places', 'quicklinks'], footer: ['session']},
    'categories-right': {categories: RIGHT_LABELS, footer: ['user', 'session']},
    'categories-hover': {search: 'none', categories: {...LEFT_LABELS, hover: true}, footer: null},
    'rail-categories': {rail: ['favorites', 'session'], categories: LEFT_LABELS, footer: null},
    'header-categories': {header: ['user', 'quicklinks', 'session'], categories: RIGHT_LABELS, footer: null},
    'grid': {main: 'home'},
    'pinned-list': {header: ['user'], main: 'home', footer: ['quicklinks', 'session']},
    'header-grid': {header: ['user', 'session'], categories: LEFT_LABELS, main: 'grid', footer: null},
    'rail-grid': {rail: ['user', 'places', 'quicklinks', 'session'], main: 'home', footer: null},
    'tabs': {header: ['user'], main: 'tabs', footer: ['quicklinks', 'session']},
    'folders': {main: 'folders', footer: ['session']},
    'two-column': {search: 'bottom', main: 'pinned-list', column: ['user', 'places', 'quicklinks', 'session'], footer: null},
    'sleek': {header: ['user'], column: ['places'], footer: ['quicklinks', 'session']},
    'icon-categories': {categories: LEFT_ICONS},
    'dash': {categories: {side: 'top', style: 'label', hover: false}, main: 'grid', footer: ['quicklinks', 'session']},
    'rail-list-tiles': {rail: ['user', 'places', 'quicklinks', 'session'], main: 'tiles', footer: null},
    'zest': {search: 'bottom', main: 'home', footer: ['user', 'session']},
    'centered-grid': {main: 'grid', largeIcons: true, footer: null},
    'paged-grid': {categories: LEFT_LABELS, main: 'grid', viewToggle: true, footer: null},
    'overview': {kind: 'overview', footer: null},
    'runner': {kind: 'runner', footer: null, geometry: 'centered'},
    'raven': {rail: ['user', 'quicklinks', 'session'], categories: LEFT_ICONS, main: 'grid', footer: null, geometry: 'side'},
    'compact': {main: 'sections'},
});

/**
 * @param {string} layoutId
 * @returns {MenuLayoutSpec} Especificacion completa; la de `classic` si el
 *     id no existe.
 */
export function layoutSpec(layoutId) {
    const overrides = LAYOUT_OVERRIDES[layoutId] ?? LAYOUT_OVERRIDES.classic;
    return Object.freeze({...BASE_SPEC, ...overrides});
}

/** Anchuras en pixeles de las columnas fijas (coinciden con stylesheet.css). */
export const MENU_REGION_WIDTHS = Object.freeze({
    rail: 57,
    labelSidebar: 178,
    iconSidebar: 52,
    column: 197,
    padding: 32,
    tile: 96,
});

/**
 * Columnas de rejilla que caben en la zona principal de un diseno, sin
 * pasar de las configuradas.
 *
 * @param {MenuLayoutSpec} spec
 * @param {number} menuWidth
 * @param {number} maxColumns - Columnas elegidas en preferencias.
 * @param {number} [tileWidth]
 * @returns {number} Al menos 1.
 */
export function fitGridColumns(spec, menuWidth, maxColumns, tileWidth = MENU_REGION_WIDTHS.tile) {
    let available = menuWidth - MENU_REGION_WIDTHS.padding;
    if (spec.rail)
        available -= MENU_REGION_WIDTHS.rail;
    if (spec.column)
        available -= MENU_REGION_WIDTHS.column;
    if (spec.categories && spec.categories.side !== 'top')
        available -= spec.categories.style === 'icon' ? MENU_REGION_WIDTHS.iconSidebar : MENU_REGION_WIDTHS.labelSidebar;
    // En el mosaico la rejilla comparte la zona con la lista.
    if (spec.main === 'tiles')
        available /= 2;
    return Math.max(1, Math.min(maxColumns, Math.floor(available / tileWidth)));
}

/**
 * Categorias del menu en orden de aparicion. Cada una agrupa varias
 * categorias de freedesktop; una aplicacion va a la primera que coincida.
 * `icons` son alternativas del tema: se usa la primera que exista.
 */
export const MENU_CATEGORIES = Object.freeze([
    {id: 'internet', label: 'Internet', xdg: ['Network', 'WebBrowser', 'Email', 'Chat'],
        icons: ['web-browser-symbolic', 'applications-internet-symbolic']},
    {id: 'office', label: 'Oficina', xdg: ['Office'], icons: ['x-office-document-symbolic', 'applications-office-symbolic']},
    {id: 'development', label: 'Desarrollo', xdg: ['Development'],
        icons: ['applications-engineering-symbolic', 'utilities-terminal-symbolic']},
    {id: 'graphics', label: 'Graficos', xdg: ['Graphics'], icons: ['applications-graphics-symbolic', 'image-x-generic-symbolic']},
    {id: 'multimedia', label: 'Multimedia', xdg: ['AudioVideo', 'Audio', 'Video'],
        icons: ['applications-multimedia-symbolic', 'audio-x-generic-symbolic']},
    {id: 'games', label: 'Juegos', xdg: ['Game'], icons: ['applications-games-symbolic', 'input-gaming-symbolic']},
    {id: 'education', label: 'Educacion', xdg: ['Education', 'Science'],
        icons: ['applications-science-symbolic', 'accessories-dictionary-symbolic']},
    {id: 'system', label: 'Sistema', xdg: ['System', 'Settings'],
        icons: ['applications-system-symbolic', 'preferences-system-symbolic']},
    {id: 'utilities', label: 'Utilidades', xdg: ['Utility', 'Accessories'],
        icons: ['applications-utilities-symbolic', 'applications-accessories-symbolic']},
]);

export const OTHER_CATEGORY = Object.freeze({id: 'other', label: 'Otros', icons: ['applications-other-symbolic']});

/** Icono de respaldo de todas las categorias. */
export const GENERIC_CATEGORY_ICON = 'view-app-grid-symbolic';

/** Maximo de resultados de busqueda por defecto. */
export const DEFAULT_SEARCH_LIMIT = 30;

/** Pesos de cada tipo de coincidencia; mayor es mejor. */
const SCORE = Object.freeze({
    namePrefix: 100,
    nameWordPrefix: 80,
    nameContains: 60,
    keyword: 40,
    description: 20,
    id: 10,
});

/**
 * @typedef {object} AppRecord
 * @property {string} id - Identificador del .desktop.
 * @property {string} name - Nombre visible.
 * @property {Array<string>} categories - Categorias freedesktop.
 * @property {Array<string>} keywords
 * @property {string} description
 */

/**
 * Convierte el campo Categories de un .desktop en una lista.
 *
 * @param {string | null | undefined} value - Por ejemplo `GTK;Utility;`.
 * @returns {Array<string>}
 */
export function parseCategories(value) {
    return (value ?? '').split(';').map(part => part.trim()).filter(Boolean);
}

/**
 * Minusculas y sin tildes, para que "camara" encuentre "Camara" con tilde.
 *
 * @param {string | null | undefined} text
 * @returns {string}
 */
export function normalizeText(text) {
    return (text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/**
 * @param {Array<string>} xdgCategories
 * @returns {string} Id de la categoria del menu, u `other`.
 */
export function categoryOf(xdgCategories) {
    const present = new Set(xdgCategories);
    const match = MENU_CATEGORIES.find(category => category.xdg.some(name => present.has(name)));
    return match ? match.id : OTHER_CATEGORY.id;
}

/**
 * @param {Array<AppRecord>} apps
 * @returns {Array<AppRecord>} Copia ordenada por nombre segun el idioma.
 */
export function sortApps(apps) {
    return [...apps].sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'}));
}

/**
 * Agrupa las aplicaciones en las categorias del menu, omitiendo las vacias.
 *
 * @param {Array<AppRecord>} apps
 * @returns {Array<{id: string, label: string, apps: Array<AppRecord>}>}
 */
export function groupByCategory(apps) {
    const buckets = new Map([...MENU_CATEGORIES, OTHER_CATEGORY].map(category => [category.id, []]));
    for (const app of apps)
        buckets.get(categoryOf(app.categories)).push(app);

    return [...MENU_CATEGORIES, OTHER_CATEGORY]
        .map(({id, label, icons}) => ({id, label, icons, apps: sortApps(buckets.get(id))}))
        .filter(group => group.apps.length > 0);
}

/**
 * @typedef {object} AppFolderDefinition
 * @property {string} id
 * @property {string} name - Nombre ya traducido.
 * @property {Array<string>} apps - Ids de .desktop incluidos expresamente.
 * @property {Array<string>} categories - Categorias freedesktop que tambien entran.
 * @property {Array<string>} excludedApps
 */

/**
 * Reparte las aplicaciones entre las carpetas de GNOME (las mismas reglas
 * que la cuadricula de aplicaciones: ids, categorias y exclusiones) y deja
 * fuera de ellas las que no entran en ninguna.
 *
 * @param {Array<AppRecord>} apps
 * @param {Array<AppFolderDefinition>} folders
 * @returns {{folders: Array<{id: string, name: string, apps: Array<AppRecord>}>, loose: Array<AppRecord>}}
 *     Carpetas no vacias en su orden y sueltas ordenadas por nombre.
 */
export function groupByFolders(apps, folders) {
    const inFolder = new Set();
    const filled = folders.map(folder => {
        const explicit = new Set(folder.apps);
        const categories = new Set(folder.categories);
        const excluded = new Set(folder.excludedApps);
        const members = apps.filter(app => !excluded.has(app.id) &&
            (explicit.has(app.id) || app.categories.some(name => categories.has(name))));
        members.forEach(app => inFolder.add(app.id));
        return {id: folder.id, name: folder.name, apps: sortApps(members)};
    }).filter(folder => folder.apps.length > 0);
    return {folders: filled, loose: sortApps(apps.filter(app => !inFolder.has(app.id)))};
}

/**
 * Puntua una aplicacion frente a la consulta ya normalizada.
 *
 * @param {AppRecord} app
 * @param {string} query
 * @returns {number} 0 si no coincide.
 */
export function scoreApp(app, query) {
    const name = normalizeText(app.name);
    if (name.startsWith(query))
        return SCORE.namePrefix;
    if (name.split(/\s+/).some(word => word.startsWith(query)))
        return SCORE.nameWordPrefix;
    if (name.includes(query))
        return SCORE.nameContains;
    if ((app.keywords ?? []).some(keyword => normalizeText(keyword).includes(query)))
        return SCORE.keyword;
    if (normalizeText(app.description).includes(query))
        return SCORE.description;
    if (normalizeText(app.id).includes(query))
        return SCORE.id;
    return 0;
}

/**
 * Busca aplicaciones por nombre, palabras clave, descripcion e id.
 *
 * @param {Array<AppRecord>} apps
 * @param {string} query - Texto tal cual lo escribe el usuario.
 * @param {number} [limit]
 * @returns {Array<AppRecord>} Mejores coincidencias primero; vacio si la consulta esta vacia.
 */
export function searchApps(apps, query, limit = DEFAULT_SEARCH_LIMIT) {
    const normalized = normalizeText(query);
    if (!normalized)
        return [];
    return apps
        .map(app => ({app, score: scoreApp(app, normalized)}))
        .filter(({score}) => score > 0)
        .sort((a, b) => b.score - a.score ||
            a.app.name.localeCompare(b.app.name, undefined, {sensitivity: 'base'}))
        .slice(0, Math.max(0, limit))
        .map(({app}) => app);
}

/**
 * Lee las opciones del menu desde los ajustes.
 *
 * @param {object} settings - Gio.Settings o doble con get_string/get_int/get_boolean.
 * @returns {{layout: string, position: string, showIcon: boolean, icon: string, label: string,
 *     width: number, height: number, gridColumns: number, gridIconSize: number, listIconSize: number,
 *     showRecent: boolean, showQuickLinks: boolean, showSession: boolean, showUser: boolean}}
 */
export function readMenuOptions(settings) {
    const layout = settings.get_string('appmenu-layout');
    const position = settings.get_string('appmenu-position');
    return {
        layout: MENU_LAYOUTS.includes(layout) ? layout : 'classic',
        position: ['left', 'center', 'right'].includes(position) ? position : 'left',
        showIcon: settings.get_boolean('appmenu-show-icon'),
        icon: settings.get_string('appmenu-icon').trim(),
        label: settings.get_string('appmenu-label').trim(),
        width: settings.get_int('appmenu-width'),
        height: settings.get_int('appmenu-height'),
        gridColumns: settings.get_int('appmenu-grid-columns'),
        gridIconSize: settings.get_int('appmenu-grid-icon-size'),
        listIconSize: settings.get_int('appmenu-list-icon-size'),
        showRecent: settings.get_boolean('appmenu-show-recent'),
        showQuickLinks: settings.get_boolean('appmenu-show-quick-links'),
        showSession: settings.get_boolean('appmenu-show-session-buttons'),
        showUser: settings.get_boolean('appmenu-show-user'),
    };
}

/**
 * Parte una lista en filas de `size` elementos (rejillas de iconos).
 *
 * @template T
 * @param {Array<T>} items
 * @param {number} size
 * @returns {Array<Array<T>>}
 * @throws {RangeError} Si `size` no es un entero positivo.
 */
export function chunk(items, size) {
    if (!Number.isInteger(size) || size < 1)
        throw new RangeError(`Tamano de fila no valido: ${size}`);
    const rows = [];
    for (let index = 0; index < items.length; index += size)
        rows.push(items.slice(index, index + size));
    return rows;
}
