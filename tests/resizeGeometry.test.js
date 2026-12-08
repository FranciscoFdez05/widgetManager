import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {RESIZE_HANDLES, resizeRect} from '../core/resizeGeometry.js';

const origin = Object.freeze({x: 100, y: 100, width: 200, height: 100});
const minSize = Object.freeze({width: 50, height: 40});

describe('RESIZE_HANDLES', () => {
    it('define los ocho tiradores con sus bordes', () => {
        assert.deepEqual(Object.keys(RESIZE_HANDLES).sort(), ['e', 'n', 'ne', 'nw', 's', 'se', 'sw', 'w']);
        assert.deepEqual(RESIZE_HANDLES.nw, {left: true, right: false, top: true, bottom: false});
        assert.deepEqual(RESIZE_HANDLES.s, {left: false, right: false, top: false, bottom: true});
    });
});

describe('resizeRect', () => {
    it('estira hacia la derecha y abajo sin mover la esquina superior izquierda', () => {
        assert.deepEqual(resizeRect(origin, RESIZE_HANDLES.se, 30, 20, minSize), {x: 100, y: 100, width: 230, height: 120});
    });

    it('estira hacia la izquierda moviendo x y dejando fijo el borde derecho', () => {
        assert.deepEqual(resizeRect(origin, RESIZE_HANDLES.w, -50, 99, minSize), {x: 50, y: 100, width: 250, height: 100});
    });

    it('encoge desde arriba hasta el minimo y no mas, con el borde inferior fijo', () => {
        assert.deepEqual(resizeRect(origin, RESIZE_HANDLES.n, 0, 500, minSize), {x: 100, y: 160, width: 200, height: 40});
    });

    it('un tirador lateral solo cambia su eje', () => {
        assert.deepEqual(resizeRect(origin, RESIZE_HANDLES.e, 40, 40, minSize), {x: 100, y: 100, width: 240, height: 100});
    });

    it('respeta el minimo en las esquinas', () => {
        assert.deepEqual(resizeRect(origin, RESIZE_HANDLES.se, -1000, -1000, minSize), {x: 100, y: 100, width: 50, height: 40});
    });

    it('redondea a pixeles enteros', () => {
        assert.deepEqual(resizeRect(origin, RESIZE_HANDLES.nw, 10.4, 10.6, minSize), {x: 110, y: 111, width: 190, height: 89});
    });
});
