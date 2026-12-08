/**
 * Colocacion libre de widgets: posicion y tamano en pixeles, sin ajustar a
 * la rejilla y con solapes permitidos. Modulo puro.
 *
 * Las coordenadas son relativas a la esquina superior izquierda de la zona
 * de widgets (la misma que usa `GridGeometry` como origen), de modo que un
 * cambio de margen o de barra superior desplaza todo por igual.
 */

import {clamp} from './gridEngine.js';

export const PLACEMENT_MODES = Object.freeze({GRID: 'grid', FREE: 'free'});

/**
 * @param {unknown} value
 * @returns {'grid' | 'free'} Modo valido; cualquier otro valor cuenta como rejilla.
 */
export function resolvePlacementMode(value) {
    return value === PLACEMENT_MODES.FREE ? PLACEMENT_MODES.FREE : PLACEMENT_MODES.GRID;
}

/**
 * Ajusta un rectangulo para que quepa entero en la zona y no baje del
 * tamano minimo. Si la zona es mas pequena que el minimo, manda la zona.
 *
 * @param {import('./layoutModel.js').FreeRect} rect
 * @param {{width: number, height: number}} area - Tamano de la zona en pixeles.
 * @param {{width: number, height: number}} minSize - Tamano minimo en pixeles.
 * @returns {import('./layoutModel.js').FreeRect} Copia ajustada y redondeada.
 *
 * @example
 * clampFreeRect({x: 900, y: 10, width: 200, height: 100}, {width: 1000, height: 600}, {width: 50, height: 50});
 * // => {x: 800, y: 10, width: 200, height: 100}
 */
export function clampFreeRect(rect, area, minSize) {
    const areaWidth = Math.max(1, Math.round(area.width));
    const areaHeight = Math.max(1, Math.round(area.height));
    const width = clamp(Math.round(rect.width), Math.min(minSize.width, areaWidth), areaWidth);
    const height = clamp(Math.round(rect.height), Math.min(minSize.height, areaHeight), areaHeight);
    return {
        x: clamp(Math.round(rect.x), 0, areaWidth - width),
        y: clamp(Math.round(rect.y), 0, areaHeight - height),
        width,
        height,
    };
}

/**
 * Rectangulo libre de un widget: el guardado o, si no tiene, el que ocupa
 * en la rejilla. Asi, al pasar a modo libre los widgets aparecen donde
 * estaban.
 *
 * @param {import('./layoutModel.js').WidgetEntry} entry
 * @param {import('./gridEngine.js').GridGeometry} geometry
 * @param {{width: number, height: number}} minSize - Tamano minimo en pixeles.
 * @returns {import('./layoutModel.js').FreeRect}
 */
export function resolveFreeRect(entry, geometry, minSize) {
    const area = {width: geometry.width, height: geometry.height};
    if (entry.free)
        return clampFreeRect(entry.free, area, minSize);

    const {width, height} = geometry.spanToPixels(entry.w, entry.h);
    return clampFreeRect({
        x: geometry.offsetX + Math.round(entry.col * geometry.pitchX),
        y: geometry.offsetY + Math.round(entry.row * geometry.pitchY),
        width,
        height,
    }, area, minSize);
}
