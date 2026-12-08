/**
 * Motor de rejilla: geometria, colisiones, colocacion y alineado de widgets.
 *
 * Modulo puro (sin imports de GNOME) para poder usarlo tanto en la shell
 * como en la ventana de preferencias y testearlo con Node.
 *
 * Todas las posiciones y tamanos se expresan en celdas: `col`, `row`
 * (origen arriba a la izquierda) y `w`, `h` (numero de celdas ocupadas).
 */

/** Tamanos predefinidos en celdas. */
export const SIZE_PRESETS = Object.freeze({
    small: Object.freeze({w: 2, h: 2}),
    medium: Object.freeze({w: 4, h: 2}),
    large: Object.freeze({w: 4, h: 4}),
    wide: Object.freeze({w: 6, h: 2}),
    tall: Object.freeze({w: 2, h: 4}),
    xlarge: Object.freeze({w: 6, h: 4}),
});

/** Ejes y modos de alineado admitidos. */
export const ALIGN_AXES = Object.freeze(['row', 'column']);
export const ALIGN_MODES = Object.freeze(['start', 'center', 'end']);

/**
 * Conversion entre pixeles y celdas para un area concreta del monitor.
 */
export class GridGeometry {
    /**
     * @param {object} params
     * @param {number} params.originX - X en pixeles de la primera celda.
     * @param {number} params.originY - Y en pixeles de la primera celda.
     * @param {number} params.width - Ancho disponible en pixeles.
     * @param {number} params.height - Alto disponible en pixeles.
     * @param {number} params.cellSize - Lado de una celda en pixeles.
     * @param {number} params.gap - Separacion entre celdas en pixeles.
     * @param {boolean} [params.center=false] - Reparte a ambos lados el
     *   sobrante que no llega a una celda entera, en vez de dejarlo todo a la
     *   derecha y abajo.
     * @param {boolean} [params.fill=false] - Reparte el sobrante entre las
     *   separaciones para que la rejilla ocupe la zona entera de borde a
     *   borde. Las celdas siguen siendo cuadradas; solo crece la separacion,
     *   menos de una celda repartida entre todas. Tiene prioridad sobre center.
     * @throws {RangeError} Si cellSize no es positivo o gap es negativo.
     */
    constructor({originX, originY, width, height, cellSize, gap, center = false, fill = false}) {
        if (!(cellSize > 0))
            throw new RangeError(`cellSize debe ser positivo: ${cellSize}`);
        if (!(gap >= 0))
            throw new RangeError(`gap no puede ser negativo: ${gap}`);

        this.originX = originX;
        this.originY = originY;
        // Tamano total de la zona: lo usa el modo libre, que no depende de
        // cuantas celdas enteras caben.
        this.width = Math.max(0, width);
        this.height = Math.max(0, height);
        this.cellSize = cellSize;
        this.gap = gap;
        this.pitch = cellSize + gap;
        // N celdas ocupan N*cell + (N-1)*gap, de ahi el +gap antes de dividir.
        this.cols = Math.max(1, Math.floor((width + gap) / this.pitch));
        this.rows = Math.max(1, Math.floor((height + gap) / this.pitch));
        // Desplazamiento de la primera celda respecto al origen de la zona.
        // El origen no se mueve porque el modo libre guarda coordenadas
        // relativas a el.
        this.gapX = fill ? filledGap(this.width, this.cols, cellSize, gap) : gap;
        this.gapY = fill ? filledGap(this.height, this.rows, cellSize, gap) : gap;
        // Paso real por eje: con fill puede ser fraccionario, por eso las
        // conversiones a pixeles redondean al final y no en cada celda.
        this.pitchX = cellSize + this.gapX;
        this.pitchY = cellSize + this.gapY;
        const centerX = center || (fill && this.cols === 1);
        const centerY = center || (fill && this.rows === 1);
        this.offsetX = centerX ? centeredOffset(this.width, this.cols, this.pitchX, this.gapX) : 0;
        this.offsetY = centerY ? centeredOffset(this.height, this.rows, this.pitchY, this.gapY) : 0;
    }

    /** @returns {number} X en pixeles de la primera celda. */
    get cellsX() {
        return this.originX + this.offsetX;
    }

    /** @returns {number} Y en pixeles de la primera celda. */
    get cellsY() {
        return this.originY + this.offsetY;
    }

    /**
     * @param {number} col
     * @param {number} row
     * @returns {{x: number, y: number}} Esquina superior izquierda en pixeles.
     */
    cellToPixel(col, row) {
        return {
            x: this.cellsX + Math.round(col * this.pitchX),
            y: this.cellsY + Math.round(row * this.pitchY),
        };
    }

    /**
     * @param {number} w - Celdas de ancho.
     * @param {number} h - Celdas de alto.
     * @returns {{width: number, height: number}} Tamano en pixeles.
     */
    spanToPixels(w, h) {
        return {
            width: Math.round(w * this.cellSize + (w - 1) * this.gapX),
            height: Math.round(h * this.cellSize + (h - 1) * this.gapY),
        };
    }

    /**
     * Celda mas cercana a una posicion en pixeles, limitada a la rejilla.
     *
     * @param {number} x
     * @param {number} y
     * @returns {{col: number, row: number}}
     */
    pixelToCell(x, y) {
        return {
            col: clamp(Math.round((x - this.cellsX) / this.pitchX), 0, this.cols - 1),
            row: clamp(Math.round((y - this.cellsY) / this.pitchY), 0, this.rows - 1),
        };
    }

    /**
     * Numero de celdas que mejor encaja con un tamano en pixeles (minimo 1).
     *
     * @param {number} width
     * @param {number} height
     * @returns {{w: number, h: number}}
     */
    pixelsToSpan(width, height) {
        return {
            w: clamp(Math.round((width + this.gapX) / this.pitchX), 1, this.cols),
            h: clamp(Math.round((height + this.gapY) / this.pitchY), 1, this.rows),
        };
    }

    /**
     * Celdas que mejor encajan con un rectangulo en pixeles. Se redondea cada
     * borde por separado: al estirar desde la izquierda o desde arriba, el
     * borde contrario se queda en su linea de la rejilla en vez de moverse
     * por redondear posicion y tamano de forma independiente.
     *
     * @param {{x: number, y: number, width: number, height: number}} rect
     * @returns {{col: number, row: number, w: number, h: number}} Siempre dentro de la rejilla.
     *
     * @example
     * // pitch 60, origen (10, 20)
     * geometry.pixelRectToCells({x: 70, y: 20, width: 110, height: 50});
     * // => {col: 1, row: 0, w: 2, h: 1}
     */
    pixelRectToCells({x, y, width, height}) {
        const col = clamp(Math.round((x - this.cellsX) / this.pitchX), 0, this.cols - 1);
        const row = clamp(Math.round((y - this.cellsY) / this.pitchY), 0, this.rows - 1);
        // El borde final de N celdas esta en N*pitch - gap, de ahi el +gap.
        const colEnd = clamp(Math.round((x + width + this.gapX - this.cellsX) / this.pitchX), col + 1, this.cols);
        const rowEnd = clamp(Math.round((y + height + this.gapY - this.cellsY) / this.pitchY), row + 1, this.rows);
        return {col, row, w: colEnd - col, h: rowEnd - row};
    }
}

/**
 * Margen que centra `count` celdas en un eje de `length` pixeles.
 *
 * @param {number} length - Pixeles disponibles en el eje.
 * @param {number} count - Celdas en el eje.
 * @param {number} pitch - Celda mas separacion.
 * @param {number} gap - Separacion entre celdas.
 * @returns {number} Pixeles enteros, nunca negativo (si no cabe ni una celda).
 */
function centeredOffset(length, count, pitch, gap) {
    return Math.max(0, Math.floor((length - (count * pitch - gap)) / 2));
}

/**
 * Separacion que hace que `count` celdas ocupen exactamente `length` pixeles.
 *
 * @param {number} length - Pixeles disponibles en el eje.
 * @param {number} count - Celdas en el eje.
 * @param {number} cellSize - Lado de una celda.
 * @param {number} gap - Separacion minima configurada.
 * @returns {number} Nunca menor que gap; con una sola celda no hay separacion
 *   que estirar y se devuelve gap tal cual.
 */
function filledGap(length, count, cellSize, gap) {
    if (count < 2)
        return gap;
    return Math.max(gap, (length - count * cellSize) / (count - 1));
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

/**
 * @param {{col: number, row: number, w: number, h: number}} a
 * @param {{col: number, row: number, w: number, h: number}} b
 * @returns {boolean} True si los rectangulos comparten alguna celda.
 */
export function rectsOverlap(a, b) {
    return a.col < b.col + b.w && b.col < a.col + a.w &&
        a.row < b.row + b.h && b.row < a.row + a.h;
}

/**
 * Ajusta un rectangulo para que quepa entero dentro de la rejilla.
 *
 * @param {{col: number, row: number, w: number, h: number}} rect
 * @param {number} cols
 * @param {number} rows
 * @returns {{col: number, row: number, w: number, h: number}} Copia ajustada.
 */
export function clampRect(rect, cols, rows) {
    const w = clamp(rect.w, 1, cols);
    const h = clamp(rect.h, 1, rows);
    return {
        ...rect,
        w,
        h,
        col: clamp(rect.col, 0, cols - w),
        row: clamp(rect.row, 0, rows - h),
    };
}

/**
 * @param {{col: number, row: number, w: number, h: number}} rect
 * @param {Array<{id: string}>} others
 * @param {string} [ignoreId] - Id a ignorar (normalmente el propio widget).
 * @returns {boolean}
 */
export function collides(rect, others, ignoreId) {
    return others.some(other => other.id !== ignoreId && rectsOverlap(rect, other));
}

/**
 * Busca la posicion libre mas cercana a la preferida.
 *
 * Recorre toda la rejilla; con rejillas de pocos cientos de celdas y unas
 * decenas de widgets el coste es despreciable y el resultado es optimo.
 *
 * @param {{w: number, h: number}} size
 * @param {Array<object>} others - Widgets ya colocados.
 * @param {number} cols
 * @param {number} rows
 * @param {{col: number, row: number}} [preferred] - Por defecto, (0, 0).
 * @param {string} [ignoreId]
 * @returns {{col: number, row: number} | null} Null si no cabe en ningun sitio.
 */
export function findFreeSlot(size, others, cols, rows, preferred = {col: 0, row: 0}, ignoreId) {
    let best = null;
    let bestDistance = Infinity;

    for (let row = 0; row + size.h <= rows; row++) {
        for (let col = 0; col + size.w <= cols; col++) {
            const candidate = {col, row, w: size.w, h: size.h};
            if (collides(candidate, others, ignoreId))
                continue;

            const distance = (col - preferred.col) ** 2 + (row - preferred.row) ** 2;
            if (distance < bestDistance) {
                best = {col, row};
                bestDistance = distance;
            }
        }
    }
    return best;
}

/**
 * Coloca un rectangulo en la rejilla: lo ajusta a los limites y, si choca,
 * lo lleva al hueco libre mas cercano.
 *
 * @param {{id?: string, col: number, row: number, w: number, h: number}} rect
 * @param {Array<object>} others
 * @param {number} cols
 * @param {number} rows
 * @returns {object | null} Rectangulo colocado o null si no hay sitio.
 */
export function placeRect(rect, others, cols, rows) {
    const clamped = clampRect(rect, cols, rows);
    if (!collides(clamped, others, rect.id))
        return clamped;

    const slot = findFreeSlot(clamped, others, cols, rows, clamped, rect.id);
    return slot ? {...clamped, ...slot} : null;
}

/**
 * Comprueba si dos intervalos [start, start+length) se solapan.
 *
 * @param {number} startA
 * @param {number} lengthA
 * @param {number} startB
 * @param {number} lengthB
 * @returns {boolean}
 */
function bandsOverlap(startA, lengthA, startB, lengthB) {
    return startA < startB + lengthB && startB < startA + lengthA;
}

/**
 * Aplica una transformacion widget a widget descartando las que provocan
 * colisiones o se salen de la rejilla, para no dejar nunca la disposicion
 * en un estado invalido.
 *
 * @param {Array<object>} widgets
 * @param {(widget: object) => object | null} transform - Devuelve el widget
 *   modificado o null si no cambia.
 * @param {number} cols
 * @param {number} rows
 * @returns {Array<object>} Nueva lista; la original no se modifica.
 */
function applySafely(widgets, transform, cols, rows) {
    const result = widgets.map(widget => ({...widget}));

    result.forEach((widget, index) => {
        const changed = transform(widget);
        if (!changed)
            return;

        const fits = changed.col >= 0 && changed.row >= 0 &&
            changed.col + changed.w <= cols && changed.row + changed.h <= rows;
        if (fits && !collides(changed, result, widget.id))
            result[index] = changed;
    });
    return result;
}

/**
 * Alinea con un widget de referencia todos los que comparten su banda.
 *
 * Con eje `row` se alinean verticalmente los widgets cuyas filas se solapan
 * con las del ancla (arriba, centro o abajo). Con eje `column`, los widgets
 * cuyas columnas se solapan (izquierda, centro o derecha).
 *
 * @param {Array<object>} widgets
 * @param {string} anchorId
 * @param {'row' | 'column'} axis
 * @param {'start' | 'center' | 'end'} mode
 * @param {number} cols
 * @param {number} rows
 * @returns {Array<object>}
 * @throws {RangeError} Si el eje o el modo no son validos.
 *
 * @example
 * // Todos los widgets de la fila del reloj quedan con el borde superior igualado.
 * alignToAnchor(widgets, 'clock-1', 'row', 'start', cols, rows);
 */
export function alignToAnchor(widgets, anchorId, axis, mode, cols, rows) {
    if (!ALIGN_AXES.includes(axis))
        throw new RangeError(`Eje de alineado no valido: ${axis}`);
    if (!ALIGN_MODES.includes(mode))
        throw new RangeError(`Modo de alineado no valido: ${mode}`);

    const anchor = widgets.find(widget => widget.id === anchorId);
    if (!anchor)
        return widgets.map(widget => ({...widget}));

    const isRow = axis === 'row';
    const posKey = isRow ? 'row' : 'col';
    const sizeKey = isRow ? 'h' : 'w';

    return applySafely(widgets, widget => {
        if (widget.id === anchorId)
            return null;
        const sameBand = isRow
            ? bandsOverlap(widget.row, widget.h, anchor.row, anchor.h)
            : bandsOverlap(widget.col, widget.w, anchor.col, anchor.w);
        if (!sameBand)
            return null;

        let target;
        if (mode === 'start')
            target = anchor[posKey];
        else if (mode === 'end')
            target = anchor[posKey] + anchor[sizeKey] - widget[sizeKey];
        else
            target = anchor[posKey] + Math.floor((anchor[sizeKey] - widget[sizeKey]) / 2);

        return target === widget[posKey] ? null : {...widget, [posKey]: target};
    }, cols, rows);
}

/**
 * Iguala al ancla el alto (eje `row`) o el ancho (eje `column`) de los
 * widgets de su misma banda.
 *
 * @param {Array<object>} widgets
 * @param {string} anchorId
 * @param {'row' | 'column'} axis
 * @param {number} cols
 * @param {number} rows
 * @returns {Array<object>}
 */
export function equalizeToAnchor(widgets, anchorId, axis, cols, rows) {
    if (!ALIGN_AXES.includes(axis))
        throw new RangeError(`Eje no valido: ${axis}`);

    const anchor = widgets.find(widget => widget.id === anchorId);
    if (!anchor)
        return widgets.map(widget => ({...widget}));

    const isRow = axis === 'row';
    return applySafely(widgets, widget => {
        if (widget.id === anchorId)
            return null;
        if (isRow && bandsOverlap(widget.row, widget.h, anchor.row, anchor.h))
            return widget.h === anchor.h ? null : {...widget, row: anchor.row, h: anchor.h};
        if (!isRow && bandsOverlap(widget.col, widget.w, anchor.col, anchor.w))
            return widget.w === anchor.w ? null : {...widget, col: anchor.col, w: anchor.w};
        return null;
    }, cols, rows);
}

/**
 * Agrupa los widgets en filas visuales (bandas de filas solapadas) y alinea
 * cada grupo por arriba con el widget mas alto del grupo.
 *
 * @param {Array<object>} widgets
 * @param {number} cols
 * @param {number} rows
 * @returns {Array<object>}
 */
export function alignAllRows(widgets, cols, rows) {
    let result = widgets.map(widget => ({...widget}));
    const sorted = [...result].sort((a, b) => a.row - b.row || a.col - b.col);
    const visited = new Set();

    for (const leader of sorted) {
        if (visited.has(leader.id))
            continue;
        const band = sorted.filter(widget => !visited.has(widget.id) &&
            bandsOverlap(widget.row, widget.h, leader.row, leader.h));
        band.forEach(widget => visited.add(widget.id));
        result = alignToAnchor(result, leader.id, 'row', 'start', cols, rows);
    }
    return result;
}

/**
 * Sube cada widget todo lo posible sin cambiar su columna (gravedad hacia
 * arriba), eliminando huecos verticales.
 *
 * @param {Array<object>} widgets
 * @param {number} cols
 * @param {number} rows
 * @returns {Array<object>}
 */
export function compactUp(widgets, cols, rows) {
    const ordered = widgets
        .map(widget => clampRect({...widget}, cols, rows))
        .sort((a, b) => a.row - b.row || a.col - b.col);
    const placed = [];

    for (const widget of ordered) {
        let row = widget.row;
        while (row > 0 && !collides({...widget, row: row - 1}, placed, widget.id))
            row--;
        placed.push({...widget, row});
    }
    return restoreOrder(widgets, placed);
}

/**
 * Recoloca todos los widgets en orden de lectura (filas de izquierda a
 * derecha) ocupando el primer hueco libre. Los que no caben conservan su
 * posicion ajustada a la rejilla.
 *
 * @param {Array<object>} widgets
 * @param {number} cols
 * @param {number} rows
 * @returns {Array<object>}
 */
export function autoArrange(widgets, cols, rows) {
    const ordered = [...widgets].sort((a, b) => a.row - b.row || a.col - b.col);
    const placed = [];

    for (const widget of ordered) {
        const sized = clampRect(widget, cols, rows);
        const slot = findFirstFit(sized, placed, cols, rows);
        placed.push(slot ? {...sized, ...slot} : sized);
    }
    return restoreOrder(widgets, placed);
}

/**
 * Primer hueco libre en orden de lectura.
 *
 * @param {{w: number, h: number}} size
 * @param {Array<object>} others
 * @param {number} cols
 * @param {number} rows
 * @returns {{col: number, row: number} | null}
 */
function findFirstFit(size, others, cols, rows) {
    for (let row = 0; row + size.h <= rows; row++) {
        for (let col = 0; col + size.w <= cols; col++) {
            if (!collides({col, row, w: size.w, h: size.h}, others))
                return {col, row};
        }
    }
    return null;
}

/**
 * Devuelve `updated` en el mismo orden que `original` (el orden de la lista
 * es el orden de apilado y no debe cambiar por recolocar).
 *
 * @param {Array<{id: string}>} original
 * @param {Array<{id: string}>} updated
 * @returns {Array<object>}
 */
function restoreOrder(original, updated) {
    const byId = new Map(updated.map(widget => [widget.id, widget]));
    return original.map(widget => byId.get(widget.id));
}
