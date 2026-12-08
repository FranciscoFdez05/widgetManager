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
 * @typedef {'user' | 'avatar' | 'favorites' | 'places' | 'quicklinks' | 'session' | 'power' | 'activities' | 'spacer'} MenuPart
 *     `avatar` es el usuario en grande y centrado; `power` un solo boton
 *     de apagar (abre el dialogo de GNOME con todas las opciones);
 *     `activities` un enlace a la vista de actividades; `spacer` empuja
 *     lo que sigue al otro extremo de la barra o columna.
 *
 * @typedef {object} MenuCategoriesSpec
 * @property {'left' | 'right' | 'top' | 'bottom' | 'drill'} side - `drill`
 *     muestra las categorias en la zona principal y, al pulsar una, sus
 *     aplicaciones con un boton para volver.
 * @property {'label' | 'icon' | 'icon-label'} style
 * @property {boolean} hover - Se eligen al pasar el raton.
 * @property {'xdg' | 'folders'} source - Categorias freedesktop o carpetas
 *     de la cuadricula de aplicaciones de GNOME.
 *
 * @typedef {object} MenuLayoutSpec
 * @property {'composed' | 'overview' | 'runner'} kind - `overview` no abre menu
 *     propio; `runner` es solo un buscador.
 * @property {'top' | 'bottom' | 'header' | 'none'} search - Sitio del
 *     buscador; `header` lo pone a la derecha de la cabecera.
 * @property {Array<MenuPart> | null} searchParts - Botones junto al buscador.
 * @property {Array<MenuPart> | null} header - Cabecera de la zona central.
 * @property {Array<MenuPart> | null} rail - Barra de iconos a la izquierda.
 * @property {MenuCategoriesSpec | null} categories
 * @property {Array<MenuPart> | null} sidebarParts - Bajo las categorias laterales.
 * @property {'list' | 'grid' | 'home' | 'pinned' | 'sections' | 'tiles' | 'tabs'} main -
 *     Con categorias, `list` y `grid` muestran la categoria elegida; sin
 *     ellas, todas las aplicaciones. `home` son las ancladas y las mas
 *     usadas; `pinned`, solo las ancladas.
 * @property {Array<MenuPart> | null} column - Columna lateral con texto.
 * @property {'left' | 'right'} columnSide
 * @property {Array<MenuPart> | null} footer - Barra inferior de la zona central.
 * @property {boolean} viewToggle - Botones para alternar rejilla y categorias.
 * @property {boolean} largeIcons - Iconos de rejilla un 50 % mayores.
 * @property {'menu' | 'side' | 'centered'} geometry - `side` ocupa toda la
 *     altura; `centered` se abre en el centro de la barra.
 * @property {number} widthScale - Factor sobre la anchura configurada, para
 *     que los disenos estrechos (una sola lista) no queden vacios.
 */

/** @type {MenuLayoutSpec} */
const BASE_SPEC = Object.freeze({
    kind: 'composed',
    search: 'top',
    searchParts: null,
    header: null,
    rail: null,
    categories: null,
    sidebarParts: null,
    main: 'list',
    column: null,
    columnSide: 'right',
    footer: null,
    viewToggle: false,
    largeIcons: false,
    geometry: 'menu',
    widthScale: 1,
});

/**
 * @param {MenuCategoriesSpec['side']} side
 * @param {MenuCategoriesSpec['style']} style
 * @param {Partial<MenuCategoriesSpec>} [extra]
 * @returns {MenuCategoriesSpec}
 */
const categoriesAt = (side, style, extra = {}) => Object.freeze({side, style, hover: false, source: 'xdg', ...extra});

/** Columna de ArcMenu, Redmond y similares: usuario, lugares, accesos y sesion al fondo. */
const PLACES_COLUMN = Object.freeze(['user', 'places', 'quicklinks', 'spacer', 'session']);
/** Pie de los disenos modernos: usuario a la izquierda y accesos y apagado a la derecha. */
const USER_FOOTER = Object.freeze(['user', 'spacer', 'quicklinks', 'power']);

/**
 * Lo que cambia cada diseno respecto a BASE_SPEC. Las equivalencias con
 * ArcMenu estan en el README; la colocacion de cada parte sigue la de su
 * boceto en ArcMenu.
 */
const LAYOUT_OVERRIDES = Object.freeze({
    'classic': {searchParts: ['power'], categories: categoriesAt('left', 'icon-label'),
        sidebarParts: ['quicklinks', 'spacer', 'session'], widthScale: 0.8},
    'sidebar-places': {search: 'bottom', categories: categoriesAt('drill', 'icon-label'), column: PLACES_COLUMN,
        widthScale: 0.8},
    'categories-right': {searchParts: ['power'], categories: categoriesAt('left', 'label'), widthScale: 0.8},
    'categories-hover': {search: 'none', categories: categoriesAt('left', 'label', {hover: true}), footer: ['activities'],
        widthScale: 0.85},
    'rail-categories': {rail: ['favorites', 'spacer', 'session'], categories: categoriesAt('left', 'icon-label'),
        widthScale: 0.9},
    'header-categories': {header: ['user', 'spacer', 'quicklinks', 'power'], categories: categoriesAt('left', 'icon-label'),
        widthScale: 0.8},
    'grid': {main: 'home', footer: USER_FOOTER},
    'pinned-list': {main: 'pinned', footer: USER_FOOTER, widthScale: 0.85},
    'header-grid': {search: 'header', header: ['user'], categories: categoriesAt('left', 'icon-label'),
        sidebarParts: ['spacer', 'session'], main: 'grid', widthScale: 1.1},
    'rail-grid': {rail: ['spacer', 'user', 'quicklinks', 'power'], header: ['avatar'], main: 'grid', widthScale: 0.9},
    'tabs': {header: ['user'], main: 'tabs', widthScale: 0.75},
    'folders': {categories: categoriesAt('bottom', 'icon-label', {source: 'folders'}), main: 'grid', largeIcons: true,
        widthScale: 1.2},
    'two-column': {main: 'grid', column: PLACES_COLUMN, widthScale: 1.05},
    'sleek': {main: 'pinned', column: ['avatar', 'places', 'spacer', 'power'], widthScale: 1.05},
    'icon-categories': {search: 'bottom', rail: ['user', 'places', 'spacer', 'session'],
        categories: categoriesAt('drill', 'icon-label'), widthScale: 0.6},
    'dash': {categories: categoriesAt('bottom', 'icon'), main: 'grid', largeIcons: true, widthScale: 1.2},
    'rail-list-tiles': {search: 'bottom', rail: ['spacer', 'user', 'quicklinks', 'power'], main: 'tiles', widthScale: 1.05},
    'zest': {search: 'bottom', searchParts: ['power'], categories: categoriesAt('left', 'icon-label'),
        column: ['user', 'places', 'spacer', 'session'], columnSide: 'left', widthScale: 0.95},
    'centered-grid': {main: 'grid', largeIcons: true},
    'paged-grid': {categories: categoriesAt('left', 'label'), main: 'grid', viewToggle: true},
    'overview': {kind: 'overview'},
    'runner': {kind: 'runner', geometry: 'centered'},
    'raven': {rail: ['user', 'quicklinks', 'spacer', 'session'], categories: categoriesAt('left', 'icon'), main: 'grid',
        geometry: 'side', widthScale: 0.75},
    'compact': {main: 'sections', footer: ['user', 'spacer', 'quicklinks', 'session'], widthScale: 0.75},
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

/** Anchura minima del menu (la misma que el minimo de `appmenu-width`). */
export const MIN_MENU_WIDTH = 280;

/**
 * @param {MenuLayoutSpec} spec
 * @param {number} width - Anchura configurada.
 * @returns {number} Anchura real del menu para ese diseno.
 */
export function menuWidthFor(spec, width) {
    return Math.max(MIN_MENU_WIDTH, Math.round(width * spec.widthScale));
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
    const side = spec.categories?.side;
    if (side === 'left' || side === 'right')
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
