import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    alignAllRows,
    alignToAnchor,
    autoArrange,
    clampRect,
    collides,
    compactUp,
    equalizeToAnchor,
    findFreeSlot,
    GridGeometry,
    placeRect,
    rectsOverlap,
} from '../core/gridEngine.js';

const widget = (id, col, row, w, h) => ({id, col, row, w, h});
const byId = (widgets, id) => widgets.find(candidate => candidate.id === id);

describe('GridGeometry', () => {
    const geometry = new GridGeometry({originX: 10, originY: 20, width: 500, height: 300, cellSize: 50, gap: 10});

    it('calcula columnas y filas contando el hueco final', () => {
        // 8 celdas = 8*50 + 7*10 = 470 <= 500; 9 celdas = 530 > 500.
        assert.equal(geometry.cols, 8);
        // 5 celdas = 290 <= 300.
        assert.equal(geometry.rows, 5);
    });

    it('convierte entre celdas y pixeles', () => {
        assert.deepEqual(geometry.cellToPixel(2, 1), {x: 130, y: 80});
        assert.deepEqual(geometry.spanToPixels(3, 2), {width: 170, height: 110});
        assert.deepEqual(geometry.pixelToCell(130, 80), {col: 2, row: 1});
    });

    it('redondea a la celda mas cercana y limita a la rejilla', () => {
        assert.deepEqual(geometry.pixelToCell(158, 109), {col: 2, row: 1});
        assert.deepEqual(geometry.pixelToCell(-500, 9999), {col: 0, row: 4});
    });

    it('convierte un tamano en pixeles a celdas con minimo 1', () => {
        assert.deepEqual(geometry.pixelsToSpan(170, 110), {w: 3, h: 2});
        assert.deepEqual(geometry.pixelsToSpan(1, 1), {w: 1, h: 1});
        assert.deepEqual(geometry.pixelsToSpan(99999, 99999), {w: 8, h: 5});
    });

    it('convierte un rectangulo en pixeles a celdas redondeando cada borde', () => {
        // pitch 60, origen (10, 20): la celda 1 empieza en x=70.
        assert.deepEqual(geometry.pixelRectToCells({x: 70, y: 20, width: 110, height: 50}), {col: 1, row: 0, w: 2, h: 1});
        // Estirado desde la izquierda: el borde derecho (fin de la col 3, x=240) no se mueve.
        assert.deepEqual(geometry.pixelRectToCells({x: 15, y: 20, width: 225, height: 50}), {col: 0, row: 0, w: 4, h: 1});
    });

    it('mantiene el rectangulo de celdas dentro de la rejilla y con al menos una celda', () => {
        assert.deepEqual(geometry.pixelRectToCells({x: -500, y: -500, width: 99999, height: 99999}), {col: 0, row: 0, w: 8, h: 5});
        assert.deepEqual(geometry.pixelRectToCells({x: 9999, y: 9999, width: 1, height: 1}), {col: 7, row: 4, w: 1, h: 1});
    });

    it('rechaza parametros invalidos', () => {
        assert.throws(() => new GridGeometry({originX: 0, originY: 0, width: 1, height: 1, cellSize: 0, gap: 0}), RangeError);
        assert.throws(() => new GridGeometry({originX: 0, originY: 0, width: 1, height: 1, cellSize: 10, gap: -1}), RangeError);
    });

    it('centrada, reparte el sobrante a ambos lados', () => {
        // 8 cols ocupan 470 de 500 (sobran 30); 5 filas ocupan 290 de 300 (sobran 10).
        const centered = new GridGeometry({originX: 10, originY: 20, width: 500, height: 300, cellSize: 50, gap: 10, center: true});
        assert.equal(centered.cols, 8);
        assert.equal(centered.offsetX, 15);
        assert.equal(centered.offsetY, 5);
        assert.deepEqual(centered.cellToPixel(0, 0), {x: 25, y: 25});
        const last = centered.cellToPixel(centered.cols - 1, centered.rows - 1);
        // Mismo hueco a la derecha y abajo que a la izquierda y arriba.
        assert.equal(10 + 500 - (last.x + 50), 15);
        assert.equal(20 + 300 - (last.y + 50), 5);
        assert.deepEqual(centered.pixelToCell(25 + 2 * 60, 25 + 60), {col: 2, row: 1});
        assert.deepEqual(centered.pixelRectToCells({x: 85, y: 25, width: 110, height: 50}), {col: 1, row: 0, w: 2, h: 1});
    });

    it('sin centrar no desplaza las celdas', () => {
        assert.equal(geometry.offsetX, 0);
        assert.equal(geometry.offsetY, 0);
    });

    it('centrada con zona menor que una celda no da desplazamiento negativo', () => {
        const tiny = new GridGeometry({originX: 0, originY: 0, width: 5, height: 5, cellSize: 50, gap: 0, center: true});
        assert.equal(tiny.offsetX, 0);
        assert.equal(tiny.offsetY, 0);
    });

    it('con fill ocupa la zona de borde a borde', () => {
        // 8 cols con gap 10 ocupan 470 de 500: los 30 sobrantes van a los 7 huecos.
        const filled = new GridGeometry({originX: 10, originY: 20, width: 500, height: 300, cellSize: 50, gap: 10, fill: true});
        assert.equal(filled.cols, 8);
        assert.equal(filled.offsetX, 0);
        assert.deepEqual(filled.cellToPixel(0, 0), {x: 10, y: 20});
        const last = filled.cellToPixel(filled.cols - 1, filled.rows - 1);
        assert.equal(last.x + 50, 10 + 500);
        assert.equal(last.y + 50, 20 + 300);
        assert.equal(filled.spanToPixels(filled.cols, filled.rows).width, 500);
        assert.equal(filled.spanToPixels(filled.cols, filled.rows).height, 300);
    });

    it('con fill la conversion de pixeles a celdas sigue el paso real', () => {
        const filled = new GridGeometry({originX: 0, originY: 0, width: 500, height: 300, cellSize: 50, gap: 10, fill: true});
        for (let col = 0; col < filled.cols; col++) {
            const {x, y} = filled.cellToPixel(col, 1);
            assert.deepEqual(filled.pixelToCell(x, y), {col, row: 1});
        }
        const span = filled.spanToPixels(3, 2);
        assert.deepEqual(filled.pixelsToSpan(span.width, span.height), {w: 3, h: 2});
        const origin = filled.cellToPixel(2, 1);
        assert.deepEqual(filled.pixelRectToCells({...origin, ...span}), {col: 2, row: 1, w: 3, h: 2});
    });

    it('con fill y una sola celda la centra y no estira la separacion', () => {
        const tiny = new GridGeometry({originX: 0, originY: 0, width: 80, height: 80, cellSize: 50, gap: 10, fill: true});
        assert.equal(tiny.cols, 1);
        assert.equal(tiny.gapX, 10);
        assert.equal(tiny.offsetX, 15);
    });

    it('tiene al menos una celda aunque no quepa ninguna', () => {
        const tiny = new GridGeometry({originX: 0, originY: 0, width: 5, height: 5, cellSize: 50, gap: 0});
        assert.equal(tiny.cols, 1);
        assert.equal(tiny.rows, 1);
    });
});

describe('colisiones y colocacion', () => {
    it('detecta solapes y no considera solape compartir borde', () => {
        assert.equal(rectsOverlap(widget('a', 0, 0, 2, 2), widget('b', 1, 1, 2, 2)), true);
        assert.equal(rectsOverlap(widget('a', 0, 0, 2, 2), widget('b', 2, 0, 2, 2)), false);
    });

    it('ignora el propio widget al comprobar colisiones', () => {
        const a = widget('a', 0, 0, 2, 2);
        assert.equal(collides(a, [a], 'a'), false);
    });

    it('ajusta el rectangulo a los limites de la rejilla', () => {
        assert.deepEqual(clampRect(widget('a', 9, 9, 3, 3), 10, 10), widget('a', 7, 7, 3, 3));
        assert.deepEqual(clampRect(widget('a', 0, 0, 20, 0), 10, 10), widget('a', 0, 0, 10, 1));
    });

    it('encuentra el hueco libre mas cercano al preferido', () => {
        const others = [widget('a', 0, 0, 2, 2)];
        assert.deepEqual(findFreeSlot({w: 2, h: 2}, others, 6, 4, {col: 0, row: 0}), {col: 2, row: 0});
    });

    it('devuelve null si no hay sitio', () => {
        assert.equal(findFreeSlot({w: 2, h: 2}, [widget('a', 0, 0, 2, 2)], 2, 2), null);
    });

    it('placeRect desplaza el widget si choca', () => {
        const others = [widget('a', 0, 0, 2, 2)];
        assert.deepEqual(placeRect(widget('b', 1, 0, 2, 2), others, 6, 4), widget('b', 2, 0, 2, 2));
    });
});

describe('alineado', () => {
    it('alinea por arriba los widgets de la misma banda de filas', () => {
        const widgets = [widget('anchor', 0, 2, 2, 2), widget('b', 3, 3, 2, 2), widget('far', 6, 8, 2, 2)];
        const result = alignToAnchor(widgets, 'anchor', 'row', 'start', 12, 12);
        assert.equal(byId(result, 'b').row, 2);
        assert.equal(byId(result, 'far').row, 8);
    });

    it('alinea por abajo y por el centro', () => {
        const widgets = [widget('anchor', 0, 0, 2, 4), widget('b', 3, 0, 2, 2)];
        assert.equal(byId(alignToAnchor(widgets, 'anchor', 'row', 'end', 12, 12), 'b').row, 2);
        assert.equal(byId(alignToAnchor(widgets, 'anchor', 'row', 'center', 12, 12), 'b').row, 1);
    });

    it('alinea columnas', () => {
        const widgets = [widget('anchor', 2, 0, 4, 2), widget('b', 3, 4, 2, 2)];
        assert.equal(byId(alignToAnchor(widgets, 'anchor', 'column', 'start', 12, 12), 'b').col, 2);
        assert.equal(byId(alignToAnchor(widgets, 'anchor', 'column', 'end', 12, 12), 'b').col, 4);
    });

    it('no aplica un alineado que provocaria colision', () => {
        const widgets = [widget('anchor', 0, 0, 2, 2), widget('blocker', 3, 0, 2, 1), widget('b', 3, 1, 2, 2)];
        const result = alignToAnchor(widgets, 'anchor', 'row', 'start', 12, 12);
        assert.equal(byId(result, 'b').row, 1);
    });

    it('no modifica la lista original', () => {
        const widgets = [widget('anchor', 0, 0, 2, 2), widget('b', 3, 1, 2, 2)];
        alignToAnchor(widgets, 'anchor', 'row', 'start', 12, 12);
        assert.equal(widgets[1].row, 1);
    });

    it('rechaza ejes y modos desconocidos', () => {
        assert.throws(() => alignToAnchor([], 'x', 'diagonal', 'start', 1, 1), RangeError);
        assert.throws(() => alignToAnchor([], 'x', 'row', 'middle', 1, 1), RangeError);
    });

    it('devuelve una copia si el ancla no existe', () => {
        const widgets = [widget('a', 0, 0, 1, 1)];
        assert.deepEqual(alignToAnchor(widgets, 'missing', 'row', 'start', 4, 4), widgets);
    });

    it('iguala la altura de la fila', () => {
        const widgets = [widget('anchor', 0, 0, 2, 3), widget('b', 3, 1, 2, 1)];
        const b = byId(equalizeToAnchor(widgets, 'anchor', 'row', 12, 12), 'b');
        assert.deepEqual([b.row, b.h], [0, 3]);
    });

    it('alinea todas las filas visuales', () => {
        const widgets = [widget('a', 0, 0, 2, 2), widget('b', 3, 1, 2, 2), widget('c', 0, 5, 2, 2), widget('d', 3, 6, 2, 2)];
        const result = alignAllRows(widgets, 12, 12);
        assert.deepEqual(result.map(item => item.row), [0, 0, 5, 5]);
    });
});

describe('reorganizacion', () => {
    it('compacta hacia arriba sin cambiar columnas', () => {
        const widgets = [widget('a', 0, 3, 2, 2), widget('b', 0, 7, 2, 2), widget('c', 4, 5, 2, 2)];
        const result = compactUp(widgets, 12, 12);
        assert.deepEqual(result.map(item => [item.col, item.row]), [[0, 0], [0, 2], [4, 0]]);
    });

    it('auto-ordena en orden de lectura conservando el orden de la lista', () => {
        const widgets = [widget('late', 8, 8, 2, 2), widget('first', 5, 0, 3, 2)];
        const result = autoArrange(widgets, 6, 6);
        assert.deepEqual(result.map(item => item.id), ['late', 'first']);
        assert.deepEqual([byId(result, 'first').col, byId(result, 'first').row], [0, 0]);
        assert.deepEqual([byId(result, 'late').col, byId(result, 'late').row], [3, 0]);
    });

    it('auto-ordenar nunca produce solapes', () => {
        const widgets = Array.from({length: 10}, (_, index) => widget(`w${index}`, index, index, 2, 2));
        const result = autoArrange(widgets, 10, 10);
        for (const item of result)
            assert.equal(collides(item, result, item.id), false);
    });
});
