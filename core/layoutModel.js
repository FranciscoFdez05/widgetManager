/**
 * Modelo de la disposicion de widgets y su (de)serializacion a JSON.
 *
 * La disposicion se guarda como una cadena JSON en GSettings. Este modulo
 * valida lo que se lee (puede haber sido editado a mano con dconf) y produce
 * siempre objetos nuevos en lugar de mutar los existentes.
 */

import {_} from './i18n.js';
import {getWidgetType, isKnownWidgetType, resolveCardStyle, resolveVariant} from './widgetCatalog.js';

export const LAYOUT_VERSION = 1;

/** Limites de un estilo propio por widget. */
const STYLE_LIMITS = Object.freeze({
    cardOpacity: [0, 1],
    cornerRadius: [0, 64],
});

/** Error de dominio para disposiciones que no se pueden interpretar. */
export class LayoutError extends Error {
    /**
     * @param {string} message
     * @param {object} [options]
     */
    constructor(message, options) {
        super(message, options);
        this.name = 'LayoutError';
    }
}

/**
 * @typedef {object} WidgetEntry
 * @property {string} id
 * @property {string} type
 * @property {number} col
 * @property {number} row
 * @property {number} w
 * @property {number} h
 * @property {object} config - Configuracion especifica del tipo.
 * @property {{cardOpacity?: number, cornerRadius?: number}} style - Estilo propio.
 * @property {string} variant - Modelo de presentacion (ver `WidgetType.variants`).
 * @property {string} cardStyle - Estilo de tarjeta (ver `CARD_STYLES`).
 * @property {FreeRect} [free] - Posicion y tamano en modo libre. Si falta, se
 *   deriva de la posicion en la rejilla.
 * @property {number} [monitor] - Monitor asignado. Si falta, el principal.
 */

/**
 * Rectangulo en pixeles relativo a la esquina superior izquierda de la zona
 * de widgets (area de trabajo menos el margen).
 *
 * @typedef {object} FreeRect
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * @typedef {object} Layout
 * @property {number} version
 * @property {Array<WidgetEntry>} widgets
 */

/**
 * @returns {Layout} Disposicion vacia.
 */
export function emptyLayout() {
    return {version: LAYOUT_VERSION, widgets: []};
}

/**
 * Interpreta la cadena guardada. Las entradas invalidas o de tipos
 * desconocidos se descartan para que un widget roto no impida cargar el resto.
 *
 * @param {string} json
 * @returns {Layout}
 * @throws {LayoutError} Si el JSON no es valido o no tiene la forma esperada.
 */
export function parseLayout(json) {
    let raw;
    try {
        raw = JSON.parse(json);
    } catch (error) {
        throw new LayoutError(_('La disposicion guardada no es JSON valido'), {cause: error});
    }
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.widgets))
        throw new LayoutError(_('La disposicion guardada no contiene la lista "widgets"'));

    const seenIds = new Set();
    const widgets = [];
    for (const candidate of raw.widgets) {
        const entry = normalizeEntry(candidate);
        if (entry && !seenIds.has(entry.id)) {
            seenIds.add(entry.id);
            widgets.push(entry);
        }
    }
    return {version: LAYOUT_VERSION, widgets};
}

/**
 * @param {Layout} layout
 * @returns {string}
 */
export function serializeLayout(layout) {
    return JSON.stringify({version: LAYOUT_VERSION, widgets: layout.widgets});
}

/**
 * @param {unknown} candidate
 * @returns {WidgetEntry | null}
 */
function normalizeEntry(candidate) {
    if (!candidate || typeof candidate !== 'object')
        return null;
    const {id, type, col, row, w, h, config, style, variant, cardStyle, free, monitor} = candidate;
    if (typeof id !== 'string' || id === '' || !isKnownWidgetType(type))
        return null;
    if (![col, row].every(isNonNegativeInteger) || ![w, h].every(isPositiveInteger))
        return null;

    return {
        id,
        type,
        col,
        row,
        w,
        h,
        config: {
            ...getWidgetType(type).defaultConfig,
            ...(isPlainObject(config) ? config : {}),
        },
        style: normalizeStyle(style),
        variant: resolveVariant(type, variant),
        cardStyle: resolveCardStyle(cardStyle),
        ...freeField(normalizeFreeRect(free)),
        ...(isNonNegativeInteger(monitor) ? {monitor} : {}),
    };
}

/**
 * Valida un rectangulo del modo libre. Lo que no sea valido se descarta y el
 * widget vuelve a usar su posicion de la rejilla.
 *
 * @param {unknown} free
 * @returns {FreeRect | null}
 */
export function normalizeFreeRect(free) {
    if (!isPlainObject(free))
        return null;
    const {x, y, width, height} = free;
    if (![x, y, width, height].every(value => typeof value === 'number' && Number.isFinite(value)))
        return null;
    if (width <= 0 || height <= 0)
        return null;
    return {
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(y)),
        width: Math.round(width),
        height: Math.round(height),
    };
}

/**
 * La clave `free` solo se incluye cuando hay rectangulo, para no guardar
 * `"free": null` en cada widget de la rejilla.
 *
 * @param {FreeRect | null} rect
 * @returns {{free?: FreeRect}}
 */
function freeField(rect) {
    return rect ? {free: rect} : {};
}

/**
 * @param {unknown} style
 * @returns {{cardOpacity?: number, cornerRadius?: number}}
 */
function normalizeStyle(style) {
    if (!isPlainObject(style))
        return {};
    const result = {};
    for (const [key, [min, max]] of Object.entries(STYLE_LIMITS)) {
        const value = style[key];
        if (typeof value === 'number' && Number.isFinite(value))
            result[key] = Math.min(Math.max(value, min), max);
    }
    return result;
}

/**
 * Crea una entrada nueva con la configuracion por defecto de su tipo.
 *
 * @param {string} type
 * @param {{col: number, row: number}} position
 * @param {() => string} [makeId] - Generador de ids, inyectable para tests.
 * @returns {WidgetEntry}
 * @throws {LayoutError} Si el tipo no existe.
 */
export function createWidgetEntry(type, position, makeId = defaultMakeId) {
    const widgetType = getWidgetType(type);
    if (!widgetType)
        throw new LayoutError(_`Tipo de widget desconocido: ${type}`);
    return {
        id: makeId(type),
        type,
        col: position.col,
        row: position.row,
        w: widgetType.defaultSize.w,
        h: widgetType.defaultSize.h,
        config: {...widgetType.defaultConfig},
        style: {},
        variant: widgetType.variants[0].id,
        cardStyle: resolveCardStyle(undefined),
    };
}

/**
 * @param {Layout} layout
 * @param {WidgetEntry} entry
 * @returns {Layout}
 */
export function addWidget(layout, entry) {
    return {...layout, widgets: [...layout.widgets, entry]};
}

/**
 * @param {Layout} layout
 * @param {string} id
 * @returns {Layout}
 */
export function removeWidget(layout, id) {
    return {...layout, widgets: layout.widgets.filter(widget => widget.id !== id)};
}

/**
 * Aplica cambios superficiales a un widget; `config` y `style` se fusionan,
 * y `variant`, `cardStyle` y `free` se validan como al leer.
 *
 * @param {Layout} layout
 * @param {string} id
 * @param {Partial<WidgetEntry>} patch
 * @returns {Layout}
 */
export function updateWidget(layout, id, patch) {
    return {
        ...layout,
        widgets: layout.widgets.map(widget => {
            if (widget.id !== id)
                return widget;
            const {free, ...rest} = {...widget, ...patch};
            return {
                ...rest,
                config: {...widget.config, ...(patch.config ?? {})},
                style: normalizeStyle({...widget.style, ...(patch.style ?? {})}),
                variant: resolveVariant(widget.type, rest.variant),
                cardStyle: resolveCardStyle(rest.cardStyle),
                ...freeField(normalizeFreeRect(free)),
            };
        }),
    };
}

/**
 * @param {Layout} layout
 * @param {Array<WidgetEntry>} widgets
 * @returns {Layout}
 */
export function replaceWidgets(layout, widgets) {
    return {...layout, widgets};
}

/**
 * @param {string} type
 * @returns {string}
 */
function defaultMakeId(type) {
    return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isNonNegativeInteger(value) {
    return Number.isInteger(value) && value >= 0;
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isPositiveInteger(value) {
    return Number.isInteger(value) && value > 0;
}
