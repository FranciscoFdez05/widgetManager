/**
 * Acciones de alto nivel sobre la disposicion (las del menu de edicion y
 * las de la pagina de preferencias). Modulo puro.
 */

import {
    alignAllRows,
    alignToAnchor,
    autoArrange,
    clampRect,
    collides,
    compactUp,
    equalizeToAnchor,
    findFreeSlot,
    SIZE_PRESETS,
} from './gridEngine.js';
import {addWidget, createWidgetEntry, removeWidget, replaceWidgets, updateWidget} from './layoutModel.js';
import {getWidgetType, resolveVariant} from './widgetCatalog.js';

/** Acciones globales disponibles en preferencias. */
export const GLOBAL_ACTIONS = Object.freeze({
    autoArrange,
    compactUp,
    alignAllRows,
});

/**
 * Aplica una accion del menu de un widget.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {{kind: string, preset?: string, axis?: string, mode?: string, value?: string}} action
 * @param {number} cols
 * @param {number} rows
 * @returns {import('./layoutModel.js').Layout} Nueva disposicion (igual si la accion no cabe).
 * @throws {RangeError} Si la accion no existe.
 */
export function applyWidgetAction(layout, widgetId, action, cols, rows) {
    switch (action.kind) {
    case 'remove':
        return removeWidget(layout, widgetId);
    case 'size':
        return resizeWidget(layout, widgetId, SIZE_PRESETS[action.preset], cols, rows);
    case 'align':
        return replaceWidgets(layout,
            alignToAnchor(layout.widgets, widgetId, action.axis, action.mode, cols, rows));
    case 'equalize':
        return replaceWidgets(layout,
            equalizeToAnchor(layout.widgets, widgetId, action.axis, cols, rows));
    case 'variant':
        return updateWidget(layout, widgetId, {variant: action.value});
    case 'cardStyle':
        return updateWidget(layout, widgetId, {cardStyle: action.value});
    case 'duplicate':
        return duplicateWidget(layout, widgetId, cols, rows);
    case 'front':
        return moveInStack(layout, widgetId, true);
    case 'back':
        return moveInStack(layout, widgetId, false);
    default:
        throw new RangeError(`Accion desconocida: ${action.kind}`);
    }
}

/**
 * Aplica una accion global (auto-ordenar, compactar, alinear filas).
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {keyof GLOBAL_ACTIONS} name
 * @param {number} cols
 * @param {number} rows
 * @returns {import('./layoutModel.js').Layout}
 * @throws {RangeError} Si la accion no existe.
 */
export function applyGlobalAction(layout, name, cols, rows) {
    const action = GLOBAL_ACTIONS[name];
    if (!action)
        throw new RangeError(`Accion global desconocida: ${name}`);
    return replaceWidgets(layout, action(layout.widgets, cols, rows));
}

/**
 * Cambia el tamano de un widget respetando su minimo y sin solapar a otros.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {{w: number, h: number}} size
 * @param {number} cols
 * @param {number} rows
 * @returns {import('./layoutModel.js').Layout}
 * @throws {RangeError} Si no se indica tamano.
 */
export function resizeWidget(layout, widgetId, size, cols, rows) {
    if (!size)
        throw new RangeError('Tamano no valido');
    const widget = layout.widgets.find(candidate => candidate.id === widgetId);
    if (!widget)
        return layout;

    const minSize = getWidgetType(widget.type).minSize;
    const candidate = clampRect({
        ...widget,
        w: Math.max(size.w, minSize.w),
        h: Math.max(size.h, minSize.h),
    }, cols, rows);
    if (collides(candidate, layout.widgets, widgetId))
        return layout;
    return updateWidget(layout, widgetId, {col: candidate.col, row: candidate.row, w: candidate.w, h: candidate.h});
}

/**
 * Coloca un widget en un rectangulo de celdas (posicion y tamano a la vez),
 * respetando su minimo y sin solapar a otros. Es lo que hace falta al
 * redimensionar desde el borde izquierdo o superior, que tambien desplazan
 * el widget.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {{col: number, row: number, w: number, h: number}} rect
 * @param {number} cols
 * @param {number} rows
 * @returns {import('./layoutModel.js').Layout} La misma disposicion (identica) si no cabe.
 */
export function setGridRect(layout, widgetId, rect, cols, rows) {
    const widget = layout.widgets.find(candidate => candidate.id === widgetId);
    if (!widget)
        return layout;

    const minSize = getWidgetType(widget.type).minSize;
    const candidate = clampRect({
        col: rect.col,
        row: rect.row,
        w: Math.max(rect.w, minSize.w),
        h: Math.max(rect.h, minSize.h),
    }, cols, rows);
    if (collides(candidate, layout.widgets, widgetId))
        return layout;
    return updateWidget(layout, widgetId, candidate);
}

/**
 * Mueve un widget a una celda; si esta ocupada, al hueco libre mas cercano.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {{col: number, row: number}} cell
 * @param {number} cols
 * @param {number} rows
 * @returns {import('./layoutModel.js').Layout}
 */
export function moveWidget(layout, widgetId, cell, cols, rows) {
    const widget = layout.widgets.find(candidate => candidate.id === widgetId);
    if (!widget)
        return layout;

    const candidate = clampRect({...widget, ...cell}, cols, rows);
    let target = candidate;
    if (collides(candidate, layout.widgets, widgetId)) {
        const slot = findFreeSlot(candidate, layout.widgets, cols, rows, candidate, widgetId);
        if (!slot)
            return layout;
        target = {...candidate, ...slot};
    }
    return updateWidget(layout, widgetId, {col: target.col, row: target.row});
}

/**
 * Anade un widget nuevo en el primer hueco libre.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} type
 * @param {number} cols
 * @param {number} rows
 * @param {() => string} [makeId]
 * @param {string} [variant] - Modelo inicial; si no existe para el tipo, el de por defecto.
 * @returns {{layout: import('./layoutModel.js').Layout, added: boolean}}
 */
export function addWidgetInFreeSlot(layout, type, cols, rows, makeId, variant) {
    const entry = createWidgetEntry(type, {col: 0, row: 0}, makeId);
    const slot = findFreeSlot(entry, layout.widgets, cols, rows);
    if (!slot)
        return {layout, added: false};
    return {layout: addWidget(layout, {...entry, ...slot, variant: resolveVariant(type, variant)}), added: true};
}

/**
 * Mueve o redimensiona un widget con el teclado. Al mover salta por encima
 * de los widgets que encuentre en esa direccion.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {{dx: number, dy: number, resize: boolean}} step - En celdas.
 * @param {number} cols
 * @param {number} rows
 * @returns {import('./layoutModel.js').Layout} La misma disposicion (identica) si no cabe.
 */
export function nudgeWidget(layout, widgetId, {dx, dy, resize}, cols, rows) {
    const widget = layout.widgets.find(candidate => candidate.id === widgetId);
    if (!widget)
        return layout;
    const {col, row, w, h} = clampRect(widget, cols, rows);
    if (resize) {
        const size = {w: w + dx, h: h + dy};
        return size.w < 1 || size.h < 1 || col + size.w > cols || row + size.h > rows
            ? layout
            : setGridRect(layout, widgetId, {col, row, ...size}, cols, rows);
    }
    for (let distance = 1; ; distance++) {
        const target = {col: col + dx * distance, row: row + dy * distance, w, h};
        if (target.col < 0 || target.row < 0 || target.col + w > cols || target.row + h > rows)
            return layout;
        if (!collides(target, layout.widgets, widgetId))
            return updateWidget(layout, widgetId, {col: target.col, row: target.row});
    }
}

/** Desplazamiento de la copia en modo libre, para que no tape al original. */
const DUPLICATE_OFFSET = 24;

/**
 * Copia un widget con su configuracion en el hueco libre mas cercano.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {number} cols
 * @param {number} rows
 * @param {() => string} [makeId]
 * @returns {import('./layoutModel.js').Layout} La misma disposicion (identica) si no cabe.
 */
export function duplicateWidget(layout, widgetId, cols, rows, makeId) {
    const source = layout.widgets.find(candidate => candidate.id === widgetId);
    if (!source)
        return layout;
    const {id} = createWidgetEntry(source.type, {col: 0, row: 0}, makeId);
    const size = clampRect(source, cols, rows);
    const slot = findFreeSlot(size, layout.widgets, cols, rows, size);
    if (!slot)
        return layout;
    const free = source.free
        ? {free: {...source.free, x: source.free.x + DUPLICATE_OFFSET, y: source.free.y + DUPLICATE_OFFSET}}
        : {};
    return addWidget(layout, {
        ...source, ...free, id, w: size.w, h: size.h, ...slot,
        config: {...source.config}, style: {...source.style},
    });
}

/**
 * Lleva un widget al final (encima de todos) o al principio (debajo) de la
 * lista, que es el orden de apilado. Solo se nota en modo libre, donde los
 * widgets pueden solaparse.
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {boolean} toFront
 * @returns {import('./layoutModel.js').Layout}
 */
export function moveInStack(layout, widgetId, toFront) {
    const widget = layout.widgets.find(candidate => candidate.id === widgetId);
    if (!widget)
        return layout;
    const others = layout.widgets.filter(candidate => candidate.id !== widgetId);
    return replaceWidgets(layout, toFront ? [...others, widget] : [widget, ...others]);
}

/**
 * Guarda la posicion y el tamano de un widget en modo libre. El rectangulo
 * debe venir ya ajustado a la zona (ver `clampFreeRect`).
 *
 * @param {import('./layoutModel.js').Layout} layout
 * @param {string} widgetId
 * @param {import('./layoutModel.js').FreeRect} rect
 * @returns {import('./layoutModel.js').Layout}
 */
export function setFreeRect(layout, widgetId, rect) {
    return updateWidget(layout, widgetId, {free: rect});
}
