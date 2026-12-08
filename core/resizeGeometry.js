/**
 * Geometria del redimensionado con el raton: que bordes mueve cada tirador
 * y como queda el rectangulo al arrastrarlo. Modulo puro.
 *
 * El lado contrario al tirador queda fijo, igual que al redimensionar una
 * ventana: estirar desde la izquierda mueve el borde izquierdo y deja quieto
 * el derecho.
 */

/**
 * @typedef {object} ResizeEdges
 * @property {boolean} left
 * @property {boolean} right
 * @property {boolean} top
 * @property {boolean} bottom
 */

/**
 * @typedef {object} PixelRect
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * @param {string} name
 * @returns {Readonly<ResizeEdges>}
 */
function edgesOf(name) {
    return Object.freeze({
        left: name.includes('w'),
        right: name.includes('e'),
        top: name.includes('n'),
        bottom: name.includes('s'),
    });
}

/**
 * Tiradores disponibles, por punto cardinal, y los bordes que mueve cada uno.
 */
export const RESIZE_HANDLES = Object.freeze(Object.fromEntries(
    ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map(name => [name, edgesOf(name)])));

/**
 * Calcula el rectangulo al arrastrar un tirador.
 *
 * @param {PixelRect} origin - Rectangulo al empezar a arrastrar.
 * @param {ResizeEdges} edges - Bordes que mueve el tirador.
 * @param {number} dx - Desplazamiento horizontal del puntero.
 * @param {number} dy - Desplazamiento vertical del puntero.
 * @param {{width: number, height: number}} minSize - Tamano minimo en pixeles.
 * @returns {PixelRect} Rectangulo nuevo, redondeado y nunca menor que el minimo.
 *
 * @example
 * resizeRect({x: 100, y: 100, width: 200, height: 100}, RESIZE_HANDLES.w, -50, 0, {width: 50, height: 50});
 * // => {x: 50, y: 100, width: 250, height: 100}
 */
export function resizeRect(origin, edges, dx, dy, minSize) {
    const [x, width] = resizeAxis(origin.x, origin.width, edges.left, edges.right, dx, minSize.width);
    const [y, height] = resizeAxis(origin.y, origin.height, edges.top, edges.bottom, dy, minSize.height);
    return {x, y, width, height};
}

/**
 * @param {number} start - Posicion inicial del eje.
 * @param {number} length - Longitud inicial del eje.
 * @param {boolean} movesStart - El tirador mueve el borde inicial.
 * @param {boolean} movesEnd - El tirador mueve el borde final.
 * @param {number} delta - Desplazamiento del puntero en el eje.
 * @param {number} minLength
 * @returns {[number, number]} Posicion y longitud nuevas.
 */
function resizeAxis(start, length, movesStart, movesEnd, delta, minLength) {
    if (movesEnd)
        return [Math.round(start), Math.round(Math.max(minLength, length + delta))];
    if (movesStart) {
        const newLength = Math.round(Math.max(minLength, length - delta));
        // El borde final se queda donde estaba aunque se llegue al minimo.
        return [Math.round(start + length - newLength), newLength];
    }
    return [Math.round(start), Math.round(length)];
}
