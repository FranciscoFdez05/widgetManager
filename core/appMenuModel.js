/**
 * Modelo del menu de aplicaciones: categorias, busqueda y agrupacion.
 *
 * Modulo puro: trabaja con registros planos `{id, name, categories,
 * keywords, description}` para poder probarse sin GNOME Shell.
 */

/** Disenos de menu disponibles (los usa tambien el esquema de ajustes). */
export const MENU_LAYOUTS = Object.freeze(['classic', 'grid', 'compact']);

/**
 * Categorias del menu en orden de aparicion. Cada una agrupa varias
 * categorias de freedesktop; una aplicacion va a la primera que coincida.
 */
export const MENU_CATEGORIES = Object.freeze([
    {id: 'internet', label: 'Internet', xdg: ['Network', 'WebBrowser', 'Email', 'Chat']},
    {id: 'office', label: 'Oficina', xdg: ['Office']},
    {id: 'development', label: 'Desarrollo', xdg: ['Development']},
    {id: 'graphics', label: 'Graficos', xdg: ['Graphics']},
    {id: 'multimedia', label: 'Multimedia', xdg: ['AudioVideo', 'Audio', 'Video']},
    {id: 'games', label: 'Juegos', xdg: ['Game']},
    {id: 'education', label: 'Educacion', xdg: ['Education', 'Science']},
    {id: 'system', label: 'Sistema', xdg: ['System', 'Settings']},
    {id: 'utilities', label: 'Utilidades', xdg: ['Utility', 'Accessories']},
]);

export const OTHER_CATEGORY = Object.freeze({id: 'other', label: 'Otros'});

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
        .map(({id, label}) => ({id, label, apps: sortApps(buckets.get(id))}))
        .filter(group => group.apps.length > 0);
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
