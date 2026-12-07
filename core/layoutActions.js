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
import {getWidgetType} from './widgetCatalog.js';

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
 * @param {{kind: string, preset?: string, axis?: string, mode?: string}} action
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
 * @returns {{layout: import('./layoutModel.js').Layout, added: boolean}}
 */
export function addWidgetInFreeSlot(layout, type, cols, rows, makeId) {
    const entry = createWidgetEntry(type, {col: 0, row: 0}, makeId);
    const slot = findFreeSlot(entry, layout.widgets, cols, rows);
    if (!slot)
        return {layout, added: false};
    return {layout: addWidget(layout, {...entry, ...slot}), added: true};
}
