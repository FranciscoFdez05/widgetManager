import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    addWidgetInFreeSlot,
    applyGlobalAction,
    applyWidgetAction,
    moveWidget,
    resizeWidget,
    setGridRect,
} from '../core/layoutActions.js';
import {
    createWidgetEntry,
    LayoutError,
    parseLayout,
    serializeLayout,
    updateWidget,
} from '../core/layoutModel.js';
import {LayoutStore} from '../core/layoutStore.js';

const entry = (id, type, col, row, w, h, extra = {}) => ({id, type, col, row, w, h, config: {}, style: {}, ...extra});
const layoutOf = (...widgets) => ({version: 1, widgets});

/** Doble minimo de Gio.Settings para LayoutStore. */
class FakeSettings {
    constructor(value) {
        this.value = value;
        this.writes = 0;
        this.handlers = new Map();
        this.nextId = 1;
    }

    get_string() {
        return this.value;
    }

    set_string(_key, value) {
        this.value = value;
        this.writes++;
        for (const handler of this.handlers.values())
            handler();
    }

    connect(_signal, handler) {
        const id = this.nextId++;
        this.handlers.set(id, handler);
        return id;
    }

    disconnect(id) {
        this.handlers.delete(id);
    }
}

describe('parseLayout', () => {
    it('descarta entradas invalidas, duplicadas o de tipos desconocidos', () => {
        const json = JSON.stringify({widgets: [
            entry('a', 'clock', 0, 0, 2, 2),
            entry('a', 'clock', 3, 0, 2, 2),
            entry('b', 'unknown', 0, 0, 2, 2),
            entry('c', 'notes', -1, 0, 2, 2),
            entry('d', 'notes', 0, 0, 0, 2),
            null,
        ]});
        assert.deepEqual(parseLayout(json).widgets.map(item => item.id), ['a']);
    });

    it('completa la configuracion con los valores por defecto del tipo', () => {
        const layout = parseLayout(JSON.stringify({widgets: [entry('a', 'clock', 0, 0, 2, 2, {config: {showSeconds: true}})]}));
        assert.deepEqual(layout.widgets[0].config, {showSeconds: true, showDate: true, appId: ''});
    });

    it('limita los valores del estilo propio', () => {
        const layout = parseLayout(JSON.stringify({widgets: [
            entry('a', 'clock', 0, 0, 2, 2, {style: {cardOpacity: 7, cornerRadius: 'x', other: 1}}),
        ]}));
        assert.deepEqual(layout.widgets[0].style, {cardOpacity: 1});
    });

    it('lanza LayoutError con JSON invalido o sin lista de widgets', () => {
        assert.throws(() => parseLayout('{no json'), LayoutError);
        assert.throws(() => parseLayout('{"version":1}'), LayoutError);
    });

    it('serializa y vuelve a leer sin perdidas', () => {
        const original = layoutOf(entry('a', 'notes', 1, 2, 3, 3, {config: {text: 'hola'}}));
        assert.deepEqual(parseLayout(serializeLayout(original)).widgets[0].config.text, 'hola');
    });
});

describe('modelo', () => {
    it('crea entradas con el tamano por defecto y un id inyectado', () => {
        const created = createWidgetEntry('calendar', {col: 1, row: 2}, () => 'fixed');
        assert.deepEqual([created.id, created.w, created.h, created.col, created.row], ['fixed', 4, 4, 1, 2]);
    });

    it('rechaza tipos desconocidos', () => {
        assert.throws(() => createWidgetEntry('nope', {col: 0, row: 0}), LayoutError);
    });

    it('fusiona config y estilo al actualizar', () => {
        const layout = layoutOf(entry('a', 'clock', 0, 0, 2, 2, {config: {showDate: true}, style: {cornerRadius: 4}}));
        const updated = updateWidget(layout, 'a', {config: {showSeconds: true}, style: {cardOpacity: 0.5}});
        assert.deepEqual(updated.widgets[0].config, {showDate: true, showSeconds: true});
        assert.deepEqual(updated.widgets[0].style, {cardOpacity: 0.5, cornerRadius: 4});
    });
});

describe('acciones', () => {
    it('mueve a la celda pedida o al hueco libre mas cercano', () => {
        const layout = layoutOf(entry('a', 'clock', 0, 0, 2, 2), entry('b', 'clock', 4, 0, 2, 2));
        assert.equal(moveWidget(layout, 'b', {col: 2, row: 0}, 10, 10).widgets[1].col, 2);
        const blocked = moveWidget(layout, 'b', {col: 1, row: 0}, 10, 10).widgets[1];
        assert.equal(collidesWith(blocked, layout.widgets[0]), false);
    });

    it('respeta el tamano minimo y no redimensiona si choca', () => {
        const layout = layoutOf(entry('a', 'calendar', 0, 0, 4, 4), entry('b', 'clock', 4, 0, 2, 2));
        const shrunk = resizeWidget(layout, 'a', {w: 1, h: 1}, 10, 10).widgets[0];
        assert.deepEqual([shrunk.w, shrunk.h], [3, 3]);
        assert.equal(resizeWidget(layout, 'a', {w: 6, h: 4}, 10, 10), layout);
    });

    it('aplica tamanos predefinidos y elimina widgets', () => {
        const layout = layoutOf(entry('a', 'clock', 0, 0, 2, 2));
        const resized = applyWidgetAction(layout, 'a', {kind: 'size', preset: 'wide'}, 10, 10).widgets[0];
        assert.deepEqual([resized.w, resized.h], [6, 2]);
        assert.equal(applyWidgetAction(layout, 'a', {kind: 'remove'}, 10, 10).widgets.length, 0);
    });

    it('rechaza acciones desconocidas', () => {
        assert.throws(() => applyWidgetAction(layoutOf(), 'a', {kind: 'fly'}, 1, 1), RangeError);
        assert.throws(() => applyGlobalAction(layoutOf(), 'fly', 1, 1), RangeError);
    });

    it('anade en el primer hueco o informa de que no cabe', () => {
        const full = layoutOf(entry('a', 'clock', 0, 0, 4, 4));
        assert.equal(addWidgetInFreeSlot(full, 'clock', 4, 4).added, false);
        const result = addWidgetInFreeSlot(full, 'clock', 8, 4, () => 'new');
        assert.equal(result.added, true);
        assert.deepEqual([result.layout.widgets[1].col, result.layout.widgets[1].row], [4, 0]);
    });
});

describe('LayoutStore', () => {
    it('devuelve una disposicion vacia y avisa si lo guardado esta corrupto', () => {
        const warnings = [];
        const store = new LayoutStore(new FakeSettings('{roto'), {warn: message => warnings.push(message)});
        assert.deepEqual(store.load().widgets, []);
        assert.equal(warnings.length, 1);
    });

    it('no escribe si no hay cambios', () => {
        const settings = new FakeSettings(serializeLayout(layoutOf(entry('a', 'clock', 0, 0, 2, 2))));
        const store = new LayoutStore(settings);
        assert.equal(store.update(layout => layout), false);
        assert.equal(settings.writes, 0);
    });

    it('escribe y notifica al cambiar', () => {
        const settings = new FakeSettings(serializeLayout(layoutOf()));
        const store = new LayoutStore(settings);
        let notified = 0;
        const handlerId = store.connectChanged(() => notified++);
        store.update(layout => ({...layout, widgets: [entry('a', 'clock', 0, 0, 2, 2)]}));
        store.disconnect(handlerId);
        assert.equal(notified, 1);
        assert.equal(store.load().widgets.length, 1);
    });
});

/**
 * @param {object} a
 * @param {object} b
 * @returns {boolean}
 */
function collidesWith(a, b) {
    return a.col < b.col + b.w && b.col < a.col + a.w && a.row < b.row + b.h && b.row < a.row + a.h;
}

describe('setGridRect', () => {
    const base = layoutOf(entry('a', 'clock', 2, 0, 2, 1), entry('b', 'notes', 6, 0, 2, 2));

    it('mueve y redimensiona a la vez', () => {
        const result = setGridRect(base, 'a', {col: 1, row: 1, w: 4, h: 2}, 10, 6);
        assert.deepEqual(pick(result, 'a'), {col: 1, row: 1, w: 4, h: 2});
    });

    it('aplica el tamano minimo del tipo', () => {
        const result = setGridRect(base, 'b', {col: 6, row: 0, w: 1, h: 1}, 10, 6);
        assert.deepEqual(pick(result, 'b'), {col: 6, row: 0, w: 2, h: 2});
    });

    it('ajusta el rectangulo a la rejilla', () => {
        const result = setGridRect(base, 'a', {col: 8, row: 5, w: 4, h: 2}, 10, 6);
        assert.deepEqual(pick(result, 'a'), {col: 6, row: 4, w: 4, h: 2});
    });

    it('devuelve la misma disposicion si choca con otro widget', () => {
        assert.equal(setGridRect(base, 'a', {col: 2, row: 0, w: 5, h: 1}, 10, 6), base);
    });

    it('devuelve la misma disposicion si el widget no existe', () => {
        assert.equal(setGridRect(base, 'x', {col: 0, row: 0, w: 2, h: 2}, 10, 6), base);
    });
});

/**
 * @param {object} layout
 * @param {string} id
 * @returns {{col: number, row: number, w: number, h: number}}
 */
function pick(layout, id) {
    const {col, row, w, h} = layout.widgets.find(widget => widget.id === id);
    return {col, row, w, h};
}
