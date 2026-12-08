import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {clampFreeRect, PLACEMENT_MODES, resolveFreeRect, resolvePlacementMode} from '../core/freePlacement.js';
import {GridGeometry} from '../core/gridEngine.js';
import {applyWidgetAction, moveInStack, setFreeRect} from '../core/layoutActions.js';
import {
    createWidgetEntry,
    normalizeFreeRect,
    parseLayout,
    serializeLayout,
    updateWidget,
} from '../core/layoutModel.js';
import {createPomodoro, phaseProgress, toggle} from '../core/pomodoro.js';
import {buildCardStyle, hexToRgb} from '../core/theme.js';
import {CARD_STYLES, resolveCardStyle, resolveVariant, WIDGET_TYPES} from '../core/widgetCatalog.js';
import {clampFraction, clockHandAngles, dayProgress, nextIndex} from '../core/widgetGraphics.js';

const entry = (id, type, extra = {}) => ({id, type, col: 0, row: 0, w: 2, h: 2, config: {}, style: {}, ...extra});
const layoutOf = (...widgets) => ({version: 1, widgets});
const THEME = {
    cardColor: '#1e1e22',
    cardOpacity: 0.85,
    foregroundColor: '#ffffff',
    accentColor: '#e0609a',
    cornerRadius: 18,
    fontFamily: '',
};

describe('catalogo de modelos', () => {
    it('todos los tipos tienen al menos dos modelos con ids unicos', () => {
        for (const type of WIDGET_TYPES) {
            assert.ok(type.variants.length >= 2, type.type);
            assert.equal(new Set(type.variants.map(variant => variant.id)).size, type.variants.length, type.type);
        }
    });

    it('resuelve el modelo pedido o el de por defecto', () => {
        assert.equal(resolveVariant('clock', 'analog'), 'analog');
        assert.equal(resolveVariant('clock', 'inexistente'), 'digital');
        assert.equal(resolveVariant('clock', undefined), 'digital');
        assert.throws(() => resolveVariant('nada', 'analog'), RangeError);
    });

    it('resuelve el estilo de tarjeta', () => {
        assert.equal(resolveCardStyle('outline'), 'outline');
        assert.equal(resolveCardStyle('rojo'), CARD_STYLES[0][0]);
        assert.equal(resolveCardStyle(null), 'card');
    });
});

describe('modelo y tarjeta en la disposicion', () => {
    it('rellena los valores por defecto y corrige los invalidos al leer', () => {
        const layout = parseLayout(JSON.stringify({widgets: [
            entry('a', 'clock'),
            entry('b', 'clock', {variant: 'analog', cardStyle: 'transparent'}),
            entry('c', 'system', {variant: 'analog', cardStyle: 42}),
        ]}));
        assert.deepEqual(layout.widgets.map(({variant, cardStyle}) => [variant, cardStyle]), [
            ['digital', 'card'],
            ['analog', 'transparent'],
            ['bars', 'card'],
        ]);
    });

    it('crea widgets con el primer modelo y tarjeta normal', () => {
        const created = createWidgetEntry('weather', {col: 1, row: 2}, () => 'w1');
        assert.equal(created.variant, 'full');
        assert.equal(created.cardStyle, 'card');
        assert.equal('free' in created, false);
    });

    it('valida el modelo al actualizar', () => {
        const layout = layoutOf(parseLayout(JSON.stringify({widgets: [entry('a', 'clock')]})).widgets[0]);
        assert.equal(updateWidget(layout, 'a', {variant: 'stacked'}).widgets[0].variant, 'stacked');
        assert.equal(updateWidget(layout, 'a', {variant: 'rings'}).widgets[0].variant, 'digital');
    });

    it('cambia modelo, tarjeta y orden desde el menu del widget', () => {
        const layout = parseLayout(JSON.stringify({widgets: [entry('a', 'clock'), entry('b', 'notes', {col: 4})]}));
        const withVariant = applyWidgetAction(layout, 'a', {kind: 'variant', value: 'minimal'}, 20, 10);
        assert.equal(withVariant.widgets[0].variant, 'minimal');
        const withCard = applyWidgetAction(layout, 'b', {kind: 'cardStyle', value: 'outline'}, 20, 10);
        assert.equal(withCard.widgets[1].cardStyle, 'outline');
        assert.deepEqual(applyWidgetAction(layout, 'a', {kind: 'front'}, 20, 10).widgets.map(w => w.id), ['b', 'a']);
        assert.deepEqual(applyWidgetAction(layout, 'b', {kind: 'back'}, 20, 10).widgets.map(w => w.id), ['b', 'a']);
    });

    it('apilar un widget que no existe no cambia nada', () => {
        const layout = layoutOf(entry('a', 'clock'));
        assert.equal(moveInStack(layout, 'zzz', true), layout);
    });
});

describe('posicion libre en la disposicion', () => {
    it('normaliza el rectangulo libre y descarta los invalidos', () => {
        assert.deepEqual(normalizeFreeRect({x: 10.4, y: -5, width: 200.6, height: 99}), {x: 10, y: 0, width: 201, height: 99});
        assert.equal(normalizeFreeRect({x: 0, y: 0, width: 0, height: 10}), null);
        assert.equal(normalizeFreeRect({x: 0, y: 0, width: '10', height: 10}), null);
        assert.equal(normalizeFreeRect({x: Infinity, y: 0, width: 10, height: 10}), null);
        assert.equal(normalizeFreeRect([1, 2, 3, 4]), null);
    });

    it('solo guarda la clave free cuando hay rectangulo', () => {
        const layout = parseLayout(JSON.stringify({widgets: [
            entry('a', 'clock'),
            entry('b', 'clock', {free: {x: 1, y: 2, width: 100, height: 80}}),
            entry('c', 'clock', {free: 'roto'}),
        ]}));
        const saved = JSON.parse(serializeLayout(layout)).widgets;
        assert.equal('free' in saved[0], false);
        assert.deepEqual(saved[1].free, {x: 1, y: 2, width: 100, height: 80});
        assert.equal('free' in saved[2], false);
    });

    it('guarda el rectangulo libre sin tocar la posicion de la rejilla', () => {
        const layout = parseLayout(JSON.stringify({widgets: [entry('a', 'clock', {col: 3, row: 1})]}));
        const updated = setFreeRect(layout, 'a', {x: 40, y: 50, width: 300, height: 120}).widgets[0];
        assert.deepEqual(updated.free, {x: 40, y: 50, width: 300, height: 120});
        assert.equal(updated.col, 3);
        assert.equal(updated.row, 1);
    });
});

describe('colocacion libre', () => {
    const area = {width: 1000, height: 600};
    const minSize = {width: 100, height: 60};

    it('interpreta el modo de colocacion', () => {
        assert.equal(resolvePlacementMode('free'), PLACEMENT_MODES.FREE);
        assert.equal(resolvePlacementMode('grid'), PLACEMENT_MODES.GRID);
        assert.equal(resolvePlacementMode('otro'), PLACEMENT_MODES.GRID);
    });

    it('mete dentro de la zona lo que se sale', () => {
        assert.deepEqual(clampFreeRect({x: 950, y: -20, width: 200, height: 100}, area, minSize),
            {x: 800, y: 0, width: 200, height: 100});
    });

    it('respeta el tamano minimo y el maximo de la zona', () => {
        assert.deepEqual(clampFreeRect({x: 0, y: 0, width: 10, height: 10}, area, minSize),
            {x: 0, y: 0, width: 100, height: 60});
        assert.deepEqual(clampFreeRect({x: 5, y: 5, width: 5000, height: 5000}, area, minSize),
            {x: 0, y: 0, width: 1000, height: 600});
    });

    it('si la zona es menor que el minimo, manda la zona', () => {
        assert.deepEqual(clampFreeRect({x: 0, y: 0, width: 300, height: 300}, {width: 80, height: 40}, minSize),
            {x: 0, y: 0, width: 80, height: 40});
    });

    it('sin rectangulo guardado usa la posicion de la rejilla', () => {
        const geometry = new GridGeometry({originX: 24, originY: 60, width: 1000, height: 600, cellSize: 64, gap: 12});
        assert.equal(geometry.width, 1000);
        assert.equal(geometry.height, 600);
        const rect = resolveFreeRect(entry('a', 'clock', {col: 2, row: 1, w: 4, h: 2}), geometry, minSize);
        assert.deepEqual(rect, {x: 152, y: 76, width: 292, height: 140});
    });

    it('sin rectangulo guardado respeta el centrado de la rejilla', () => {
        // 13 cols ocupan 976 de 1000 (offset 12); 8 filas ocupan 596 de 600 (offset 2).
        const geometry = new GridGeometry({originX: 24, originY: 60, width: 1000, height: 600, cellSize: 64, gap: 12, center: true});
        const rect = resolveFreeRect(entry('a', 'clock', {col: 2, row: 1, w: 4, h: 2}), geometry, minSize);
        assert.deepEqual(rect, {x: 164, y: 78, width: 292, height: 140});
    });

    it('con rectangulo guardado lo usa, ajustado a la zona actual', () => {
        const geometry = new GridGeometry({originX: 0, originY: 0, width: 500, height: 400, cellSize: 64, gap: 12});
        const stored = entry('a', 'clock', {free: {x: 450, y: 10, width: 200, height: 100}});
        assert.deepEqual(resolveFreeRect(stored, geometry, minSize), {x: 300, y: 10, width: 200, height: 100});
    });
});

describe('estilo de tarjeta', () => {
    it('la tarjeta normal lleva fondo con opacidad', () => {
        assert.match(buildCardStyle(THEME), /background-color: rgba\(30, 30, 34, 0\.85\)/);
        assert.match(buildCardStyle(THEME, 'card'), /border-radius: 18px/);
    });

    it('la transparente no lleva fondo y si sombra en el texto', () => {
        const css = buildCardStyle(THEME, 'transparent');
        assert.match(css, /background-color: transparent/);
        assert.match(css, /text-shadow/);
        assert.doesNotMatch(css, /border:/);
    });

    it('la de contorno lleva borde del color del texto', () => {
        assert.match(buildCardStyle(THEME, 'outline'), /border: 2px solid rgba\(255, 255, 255, 0\.55\)/);
    });

    it('convierte colores a componentes para Cairo', () => {
        assert.deepEqual(hexToRgb('#ff0000'), {red: 1, green: 0, blue: 0});
        assert.throws(() => hexToRgb('rojo'), RangeError);
    });
});

describe('calculos de los modelos graficos', () => {
    const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

    it('calcula los angulos de las agujas', () => {
        const threeOclock = clockHandAngles(15, 0, 0);
        close(threeOclock.hour, Math.PI / 2);
        close(threeOclock.minute, 0);
        const halfPastSix = clockHandAngles(6, 30, 0);
        close(halfPastSix.minute, Math.PI);
        // La aguja de las horas esta a medio camino entre las 6 y las 7.
        close(halfPastSix.hour, (6.5 / 12) * 2 * Math.PI);
        close(clockHandAngles(0, 0, 15).second, Math.PI / 2);
    });

    it('calcula el progreso del dia solar', () => {
        const sunrise = new Date('2026-06-21T06:00:00Z');
        const sunset = new Date('2026-06-21T18:00:00Z');
        close(dayProgress(new Date('2026-06-21T12:00:00Z'), sunrise, sunset), 0.5);
        assert.equal(dayProgress(new Date('2026-06-21T03:00:00Z'), sunrise, sunset), 0);
        assert.equal(dayProgress(new Date('2026-06-21T22:00:00Z'), sunrise, sunset), 1);
        assert.equal(dayProgress(new Date(), null, sunset), null);
        assert.equal(dayProgress(new Date(), sunset, sunrise), null);
    });

    it('acota fracciones y recorre listas circulares', () => {
        assert.equal(clampFraction(1.5), 1);
        assert.equal(clampFraction(-1), 0);
        assert.equal(clampFraction(Number.NaN), 0);
        assert.equal(nextIndex(2, 3), 0);
        assert.equal(nextIndex(0, 3), 1);
        assert.equal(nextIndex(5, 0), 0);
    });

    it('calcula el progreso de la fase del pomodoro', () => {
        const settings = {workMinutes: 10, shortBreakMinutes: 5, longBreakMinutes: 15, sessionsBeforeLongBreak: 4};
        const stopped = createPomodoro(settings);
        assert.equal(phaseProgress(stopped, settings, 0), 0);
        const running = toggle(stopped, 0);
        close(phaseProgress(running, settings, 5 * 60000), 0.5);
        assert.equal(phaseProgress(running, settings, 20 * 60000), 1);
    });
});
