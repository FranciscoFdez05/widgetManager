import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {MENU_LAYOUTS} from '../core/appMenuModel.js';
import {
    menuLayoutSketch,
    SKETCH_TONES,
    widgetVariantSketch,
} from '../core/previewSketches.js';
import {WIDGET_TYPES} from '../core/widgetCatalog.js';

const KINDS = new Set(['rect', 'circle', 'arc', 'line', 'text']);
const TONES = new Set(SKETCH_TONES);
// Margen para trazos que rozan el borde (agujas, arcos).
const EPSILON = 0.06;

/**
 * Comprueba que todas las primitivas son validas y caen dentro del boceto.
 *
 * @param {import('../core/previewSketches.js').Sketch} sketch
 * @param {string} name
 */
function assertValidSketch(sketch, name) {
    assert.ok(sketch.aspect > 0, `${name}: aspecto`);
    assert.ok(sketch.shapes.length > 0, `${name}: sin primitivas`);
    for (const shape of sketch.shapes) {
        assert.ok(KINDS.has(shape.kind), `${name}: tipo ${shape.kind}`);
        assert.ok(TONES.has(shape.tone), `${name}: tono ${shape.tone}`);
        const coords = [shape.x, shape.y, shape.x2, shape.y2].filter(value => value !== undefined);
        for (const value of coords) {
            assert.ok(Number.isFinite(value), `${name}: coordenada no numerica`);
            assert.ok(value >= -EPSILON && value <= 1 + EPSILON, `${name}: coordenada ${value} fuera del boceto`);
        }
        if (shape.kind === 'rect') {
            assert.ok(shape.w > 0 && shape.h > 0, `${name}: rectangulo vacio`);
            assert.ok(shape.x + shape.w <= 1 + EPSILON && shape.y + shape.h <= 1 + EPSILON, `${name}: rectangulo desbordado`);
        }
        if (shape.kind === 'text')
            assert.ok(shape.text.length > 0 && shape.size > 0, `${name}: texto vacio`);
    }
}

describe('bocetos de menu', () => {
    it('cada diseno tiene un boceto valido', () => {
        for (const layout of MENU_LAYOUTS) {
            const sketch = menuLayoutSketch(layout);
            // Proporciones entre la del diseno mas estrecho y la del buscador centrado.
            assert.ok(sketch.aspect >= 0.5 && sketch.aspect <= 2, `${layout}: aspecto ${sketch.aspect}`);
            assertValidSketch(sketch, layout);
        }
    });

    it('los disenos se distinguen entre si', () => {
        const serialized = MENU_LAYOUTS.map(layout => JSON.stringify(menuLayoutSketch(layout)));
        assert.equal(new Set(serialized).size, MENU_LAYOUTS.length);
    });

    it('los disenos de una sola lista son verticales y los de rejilla ancha, apaisados', () => {
        assert.ok(menuLayoutSketch('icon-categories').aspect < 1);
        assert.ok(menuLayoutSketch('tabs').aspect < 1);
        assert.ok(menuLayoutSketch('folders').aspect > 1);
        assert.ok(menuLayoutSketch('dash').aspect > 1);
    });

    it('los contornos finos tienen un grosor valido', () => {
        for (const layout of MENU_LAYOUTS) {
            for (const shape of menuLayoutSketch(layout).shapes.filter(item => item.stroke !== undefined))
                assert.ok(shape.stroke > 0 && shape.stroke < 0.05, layout);
        }
    });

    it('rechaza un diseno desconocido', () => {
        assert.throws(() => menuLayoutSketch('inexistente'), RangeError);
    });
});

describe('bocetos de widgets', () => {
    it('cada modelo de cada widget tiene un boceto valido', () => {
        for (const {type, variants} of WIDGET_TYPES) {
            for (const {id} of variants)
                assertValidSketch(widgetVariantSketch(type, id), `${type}/${id}`);
        }
    });

    it('los modelos de un mismo widget se distinguen entre si', () => {
        for (const {type, variants} of WIDGET_TYPES) {
            const serialized = variants.map(({id}) => JSON.stringify(widgetVariantSketch(type, id)));
            assert.equal(new Set(serialized).size, variants.length, type);
        }
    });

    it('usa la proporcion del tamano por defecto del widget', () => {
        for (const {type, defaultSize} of WIDGET_TYPES)
            assert.equal(widgetVariantSketch(type).aspect, defaultSize.w / defaultSize.h, type);
    });

    it('sin modelo usa el de por defecto', () => {
        for (const {type, variants} of WIDGET_TYPES)
            assert.deepEqual(widgetVariantSketch(type), widgetVariantSketch(type, variants[0].id), type);
    });

    it('rechaza tipos y modelos desconocidos', () => {
        assert.throws(() => widgetVariantSketch('inexistente'), RangeError);
        assert.throws(() => widgetVariantSketch('clock', 'inexistente'), RangeError);
    });
});
