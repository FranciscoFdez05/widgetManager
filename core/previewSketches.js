/**
 * Bocetos de vista previa para las galerias de preferencias: cada diseno
 * del menu de aplicaciones y cada modelo de widget se describe como una
 * lista de primitivas geometricas que `prefs/sketchView.js` dibuja con Cairo.
 *
 * Modulo puro (sin GTK) para poder probarse con node. Todas las
 * coordenadas son fracciones 0..1 del area del boceto; los radios de los
 * circulos son fracciones del lado menor para que salgan redondos.
 *
 * Tonos: `fg` (texto principal), `soft` (texto secundario), `faint`
 * (fondos y pistas), `accent` (color de acento).
 */

import {MENU_LAYOUTS} from './appMenuModel.js';
import {WIDGET_TYPES} from './widgetCatalog.js';

/** Relacion de aspecto (ancho / alto) de los bocetos de menu. */
export const MENU_SKETCH_ASPECT = 4 / 3;

/** Tonos validos de una primitiva. */
export const SKETCH_TONES = Object.freeze(['fg', 'soft', 'faint', 'accent']);

/**
 * @typedef {object} SketchShape
 * @property {'rect' | 'circle' | 'arc' | 'line' | 'text'} kind
 * @property {string} tone - Uno de SKETCH_TONES.
 * @property {number} [x]
 * @property {number} [y]
 * @property {number} [w]
 * @property {number} [h]
 * @property {number} [r] - Radio (circle, arc) o radio de esquina relativo al alto (rect).
 * @property {number} [x2]
 * @property {number} [y2]
 * @property {number} [start] - Inicio del arco en vueltas (0 = las 12).
 * @property {number} [end] - Fin del arco en vueltas.
 * @property {boolean} [fill] - Relleno (true) o solo trazo (false).
 * @property {string} [text]
 * @property {number} [size] - Alto de letra relativo al alto del boceto.
 * @property {'left' | 'center' | 'right'} [align]
 * @property {boolean} [bold]
 */

/**
 * @typedef {object} Sketch
 * @property {number} aspect - Ancho / alto.
 * @property {Array<SketchShape>} shapes - En orden de dibujo.
 */

const rect = (x, y, w, h, tone = 'faint', r = 0.08, fill = true) => ({kind: 'rect', x, y, w, h, r, tone, fill});
const circle = (x, y, r, tone = 'faint', fill = true) => ({kind: 'circle', x, y, r, tone, fill});
const arc = (x, y, r, start, end, tone = 'accent') => ({kind: 'arc', x, y, r, start, end, tone});
const line = (x, y, x2, y2, tone = 'fg') => ({kind: 'line', x, y, x2, y2, tone});
const text = (x, y, value, size, {tone = 'fg', align = 'left', bold = false} = {}) =>
    ({kind: 'text', x, y, text: value, size, tone, align, bold});

/**
 * Barra fina que representa una linea de texto.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {string} [tone]
 * @param {number} [h]
 * @returns {SketchShape}
 */
const bar = (x, y, w, tone = 'soft', h = 0.05) => rect(x, y, w, h, tone, 0.5);

/**
 * Varias barras de texto apiladas, con anchos alternos para que parezcan
 * parrafos y no una tabla.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} count
 * @param {number} gap - Separacion vertical entre barras.
 * @param {string} [tone]
 * @returns {Array<SketchShape>}
 */
function textLines(x, y, w, count, gap, tone = 'soft') {
    const widths = [1, 0.75, 0.9, 0.6];
    return Array.from({length: count}, (_, index) => bar(x, y + index * gap, w * widths[index % widths.length], tone));
}

/**
 * Rejilla de iconos cuadrados (aplicaciones, dias, contribuciones).
 *
 * @param {object} params
 * @param {number} params.x
 * @param {number} params.y
 * @param {number} params.cols
 * @param {number} params.rows
 * @param {number} params.cellW
 * @param {number} params.cellH
 * @param {number} params.size - Fraccion de la celda que ocupa cada cuadro.
 * @param {(col: number, row: number) => string} [params.toneOf]
 * @returns {Array<SketchShape>}
 */
function cells({x, y, cols, rows, cellW, cellH, size, toneOf = () => 'faint'}) {
    const shapes = [];
    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            shapes.push(rect(x + col * cellW, y + row * cellH, cellW * size, cellH * size,
                toneOf(col, row), 0.25));
        }
    }
    return shapes;
}

/**
 * Esfera de reloj analogico con marcas y agujas fijas en las 10:10.
 *
 * @param {number} x - Centro.
 * @param {number} y - Centro.
 * @param {number} r - Radio relativo al lado menor.
 * @param {number} aspect - Para convertir el radio a fracciones de cada eje.
 * @returns {Array<SketchShape>}
 */
function clockFace(x, y, r, aspect) {
    const rx = aspect >= 1 ? r / aspect : r;
    const ry = aspect >= 1 ? r : r * aspect;
    const hand = (turns, length, tone) => {
        const angle = turns * 2 * Math.PI;
        return line(x, y, x + Math.sin(angle) * rx * length, y - Math.cos(angle) * ry * length, tone);
    };
    const ticks = Array.from({length: 12}, (_, index) => {
        const angle = (index / 12) * 2 * Math.PI;
        const inner = index % 3 === 0 ? 0.78 : 0.86;
        return line(x + Math.sin(angle) * rx * inner, y - Math.cos(angle) * ry * inner,
            x + Math.sin(angle) * rx * 0.95, y - Math.cos(angle) * ry * 0.95, 'soft');
    });
    return [
        circle(x, y, r, 'faint'),
        ...ticks,
        hand(10 / 12 + 10 / 720, 0.5, 'fg'),
        hand(10 / 60, 0.75, 'fg'),
        hand(0.55, 0.8, 'accent'),
        circle(x, y, r * 0.06, 'accent'),
    ];
}

/** Barra de controles multimedia: anterior, reproducir, siguiente. */
function mediaControls(x, y, r) {
    return [circle(x - r * 2.6, y, r * 0.7, 'soft'), circle(x, y, r, 'accent'), circle(x + r * 2.6, y, r * 0.7, 'soft')];
}

/** Funciones que generan cada boceto de widget, por tipo y modelo. */
const WIDGET_SKETCHES = Object.freeze({
    clock: {
        digital: () => [text(0.5, 0.62, '12:30', 0.48, {align: 'center', bold: true}), bar(0.32, 0.76, 0.36)],
        analog: aspect => [...clockFace(0.5, 0.44, 0.36, aspect), bar(0.38, 0.88, 0.24)],
        minimal: () => [text(0.1, 0.58, '12:30', 0.36), bar(0.1, 0.7, 0.3)],
        stacked: () => [
            text(0.5, 0.42, '12', 0.36, {align: 'center', bold: true}),
            text(0.5, 0.78, '30', 0.36, {align: 'center', tone: 'accent', bold: true}),
            bar(0.8, 0.46, 0.12),
        ],
    },
    calendar: {
        month: () => [
            bar(0.1, 0.08, 0.4, 'fg', 0.06),
            ...cells({x: 0.1, y: 0.2, cols: 7, rows: 5, cellW: 0.115, cellH: 0.15, size: 0.7,
                toneOf: (col, row) => (col === 3 && row === 2 ? 'accent' : 'faint')}),
        ],
        day: () => [
            bar(0.3, 0.12, 0.4, 'accent', 0.07),
            text(0.5, 0.7, '8', 0.52, {align: 'center', bold: true}),
            bar(0.25, 0.8, 0.5),
        ],
        week: () => [
            bar(0.1, 0.12, 0.4, 'fg', 0.06),
            ...cells({x: 0.08, y: 0.35, cols: 7, rows: 1, cellW: 0.125, cellH: 0.4, size: 0.8,
                toneOf: col => (col === 1 ? 'accent' : 'faint')}),
            ...textLines(0.1, 0.84, 0.6, 1, 0),
        ],
    },
    notes: {
        note: () => [bar(0.1, 0.1, 0.4, 'fg', 0.07), ...textLines(0.1, 0.3, 0.8, 5, 0.12)],
        list: () => [
            bar(0.1, 0.1, 0.4, 'fg', 0.07),
            ...[0.3, 0.45, 0.6, 0.75].flatMap((y, index) => [
                circle(0.14, y + 0.025, 0.03, 'accent'),
                bar(0.22, y, [0.6, 0.45, 0.55, 0.35][index]),
            ]),
        ],
        highlight: () => [rect(0, 0, 1, 1, 'accent', 0.1), ...textLines(0.12, 0.25, 0.76, 4, 0.14, 'fg')],
    },
    system: {
        bars: () => ['CPU', 'RAM', 'Disco'].flatMap((label, index) => {
            const y = 0.18 + index * 0.28;
            return [
                text(0.08, y, label, 0.11, {tone: 'soft'}),
                rect(0.08, y + 0.06, 0.84, 0.06, 'faint', 0.5),
                rect(0.08, y + 0.06, [0.35, 0.6, 0.45][index] * 0.84, 0.06, 'accent', 0.5),
            ];
        }),
        rings: () => [0.2, 0.5, 0.8].flatMap((x, index) => [
            circle(x, 0.45, 0.16, 'faint', false),
            arc(x, 0.45, 0.16, 0, [0.35, 0.6, 0.45][index]),
            bar(x - 0.07, 0.8, 0.14),
        ]),
        compact: () => [0.25, 0.45, 0.65].flatMap((y, index) => [
            bar(0.08, y, 0.2),
            text(0.92, y + 0.06, ['35%', '60%', '45%'][index], 0.13, {align: 'right', bold: true}),
        ]),
    },
    media: {
        full: () => [
            rect(0.06, 0.15, 0.28, 0.7, 'faint', 0.12),
            bar(0.42, 0.2, 0.4, 'fg', 0.08),
            bar(0.42, 0.36, 0.28, 'accent', 0.06),
            ...mediaControls(0.62, 0.58, 0.08),
            rect(0.42, 0.8, 0.5, 0.04, 'faint', 0.5),
            rect(0.42, 0.8, 0.22, 0.04, 'accent', 0.5),
        ],
        compact: () => [
            bar(0.06, 0.36, 0.38, 'fg', 0.09),
            bar(0.06, 0.54, 0.26, 'accent', 0.07),
            ...mediaControls(0.78, 0.5, 0.1),
        ],
        cover: () => [
            rect(0.36, 0.06, 0.28, 0.5, 'faint', 0.12),
            bar(0.32, 0.64, 0.36, 'fg', 0.06),
            bar(0.38, 0.74, 0.24, 'accent', 0.05),
            ...mediaControls(0.5, 0.88, 0.06),
        ],
    },
    weather: {
        full: () => [
            bar(0.08, 0.1, 0.35),
            circle(0.25, 0.42, 0.14, 'accent'),
            text(0.92, 0.52, '21°', 0.3, {align: 'right', bold: true}),
            ...[0.12, 0.26, 0.4, 0.54, 0.68, 0.82].flatMap(x => [
                circle(x + 0.03, 0.75, 0.04, 'soft'), bar(x, 0.85, 0.07),
            ]),
        ],
        compact: () => [
            circle(0.24, 0.5, 0.16, 'accent'),
            text(0.9, 0.62, '21°', 0.34, {align: 'right', bold: true}),
        ],
        forecast: () => [
            bar(0.08, 0.12, 0.35),
            ...[0.08, 0.3, 0.52, 0.74].flatMap(x => [
                circle(x + 0.09, 0.48, 0.1, 'accent'), bar(x + 0.03, 0.72, 0.12), bar(x + 0.05, 0.82, 0.08, 'faint'),
            ]),
        ],
    },
    solar: {
        full: () => [
            bar(0.08, 0.12, 0.3),
            bar(0.08, 0.3, 0.25, 'accent', 0.06),
            text(0.08, 0.62, '07:42', 0.26, {bold: true}),
            ...textLines(0.08, 0.74, 0.5, 2, 0.1),
            circle(0.78, 0.45, 0.15, 'soft'),
        ],
        arc: () => [
            bar(0.08, 0.1, 0.3),
            bar(0.08, 0.24, 0.24, 'accent', 0.06),
            line(0.08, 0.88, 0.92, 0.88, 'soft'),
            arc(0.5, 0.88, 0.5, -0.25, 0.25, 'faint'),
            arc(0.5, 0.88, 0.5, -0.25, -0.02, 'accent'),
            circle(0.46, 0.39, 0.05, 'accent'),
        ],
        compact: () => [
            bar(0.3, 0.3, 0.4, 'accent', 0.07),
            text(0.5, 0.72, '07:42', 0.3, {align: 'center', bold: true}),
        ],
    },
    rss: {
        list: () => [
            bar(0.08, 0.08, 0.35, 'fg', 0.06),
            ...[0.24, 0.43, 0.62, 0.81].flatMap(y => [bar(0.08, y, 0.8, 'fg', 0.045), bar(0.08, y + 0.08, 0.3, 'faint', 0.035)]),
        ],
        headlines: () => [
            bar(0.08, 0.08, 0.35, 'fg', 0.06),
            ...[0.24, 0.36, 0.48, 0.6, 0.72, 0.84].map((y, index) => bar(0.08, y, [0.84, 0.7, 0.78, 0.6][index % 4], 'fg', 0.045)),
        ],
        rotating: () => [
            bar(0.08, 0.08, 0.35, 'fg', 0.06),
            ...textLines(0.08, 0.35, 0.84, 3, 0.12, 'fg'),
            bar(0.08, 0.76, 0.3, 'faint'),
            ...[0.44, 0.5, 0.56].map((x, index) => circle(x, 0.9, 0.02, index === 0 ? 'accent' : 'soft')),
        ],
    },
    github: {
        full: () => [
            text(0.08, 0.34, '1.204', 0.14, {bold: true}),
            bar(0.08, 0.44, 0.16),
            text(0.08, 0.72, '12', 0.14, {bold: true, tone: 'accent'}),
            bar(0.08, 0.82, 0.12),
            ...cells({x: 0.32, y: 0.12, cols: 13, rows: 7, cellW: 0.05, cellH: 0.11, size: 0.8,
                toneOf: (col, row) => contributionTone(col, row)}),
        ],
        heatmap: () => cells({x: 0.06, y: 0.1, cols: 18, rows: 7, cellW: 0.049, cellH: 0.115, size: 0.8,
            toneOf: (col, row) => contributionTone(col, row)}),
        stats: () => [0.12, 0.42, 0.72].flatMap((x, index) => [
            text(x + 0.08, 0.55, ['1.204', '12', '38'][index], 0.2, {align: 'center', bold: true, tone: index === 1 ? 'accent' : 'fg'}),
            bar(x, 0.68, 0.16),
        ]),
    },
    pomodoro: {
        full: () => [
            bar(0.3, 0.1, 0.4, 'accent', 0.06),
            text(0.5, 0.5, '25:00', 0.24, {align: 'center', bold: true}),
            rect(0.12, 0.6, 0.76, 0.05, 'faint', 0.5),
            rect(0.12, 0.6, 0.3, 0.05, 'accent', 0.5),
            rect(0.18, 0.76, 0.28, 0.12, 'soft', 0.4),
            rect(0.54, 0.76, 0.28, 0.12, 'faint', 0.4),
        ],
        ring: () => [
            circle(0.5, 0.45, 0.32, 'faint', false),
            arc(0.5, 0.45, 0.32, 0, 0.4),
            text(0.5, 0.5, '25:00', 0.14, {align: 'center', bold: true}),
            ...[0.42, 0.5, 0.58].map((x, index) => circle(x, 0.9, 0.03, index === 0 ? 'accent' : 'soft')),
        ],
        minimal: () => [
            text(0.5, 0.58, '25:00', 0.28, {align: 'center', bold: true}),
            bar(0.38, 0.7, 0.24, 'accent'),
        ],
    },
    worldClock: {
        list: () => [0.2, 0.45, 0.7].flatMap((y, index) => [
            bar(0.08, y, 0.35, 'fg', 0.06),
            bar(0.08, y + 0.1, 0.2, 'faint', 0.04),
            text(0.92, y + 0.12, ['09:30', '04:30', '17:30'][index], 0.15, {align: 'right', bold: true}),
        ]),
        columns: () => [0.2, 0.5, 0.8].flatMap((x, index) => [
            text(x, 0.5, ['09:30', '04:30', '17:30'][index], 0.13, {align: 'center', bold: true}),
            bar(x - 0.1, 0.62, 0.2),
        ]),
        analog: aspect => [0.2, 0.5, 0.8].flatMap(x => [
            ...clockFace(x, 0.42, 0.19, aspect),
            bar(x - 0.08, 0.82, 0.16),
        ]),
    },
});

/**
 * Patron fijo de casillas de contribuciones: varia por columna y fila para
 * que parezca un mapa real sin depender del azar (los tests lo comparan).
 *
 * @param {number} col
 * @param {number} row
 * @returns {string}
 */
function contributionTone(col, row) {
    const value = (col * 7 + row * 3) % 5;
    if (value === 0)
        return 'accent';
    return value < 3 ? 'faint' : 'soft';
}

/**
 * Cabecera comun de los menus: campo de busqueda.
 *
 * @returns {Array<SketchShape>}
 */
function menuSearch() {
    return [rect(0.05, 0.05, 0.9, 0.09, 'faint', 0.5), circle(0.09, 0.095, 0.02, 'soft', false), bar(0.12, 0.08, 0.25, 'soft', 0.03)];
}

/**
 * Pie comun de los menus: usuario y botones de sesion.
 *
 * @returns {Array<SketchShape>}
 */
function menuFooter() {
    return [
        line(0.05, 0.86, 0.95, 0.86, 'faint'),
        circle(0.08, 0.93, 0.025, 'accent'),
        bar(0.12, 0.915, 0.15, 'fg', 0.03),
        ...[0.67, 0.74, 0.81, 0.88].map(x => circle(x, 0.93, 0.02, 'soft')),
    ];
}

/** Lista de aplicaciones: icono redondeado y nombre. */
function appList(x, y, w, count, gap) {
    return Array.from({length: count}, (_, index) => [
        rect(x, y + index * gap, 0.035, 0.045, index === 0 ? 'accent' : 'faint', 0.3),
        bar(x + 0.05, y + index * gap + 0.01, w * [0.55, 0.4, 0.5, 0.35][index % 4], 'soft', 0.025),
    ]).flat();
}

const MENU_SKETCHES = Object.freeze({
    classic: () => [
        ...menuSearch(),
        rect(0.05, 0.19, 0.3, 0.06, 'soft', 0.3),
        ...[0.2, 0.28, 0.36, 0.44, 0.52, 0.6, 0.68, 0.76].map((y, index) =>
            bar(0.08, y + 0.01, [0.18, 0.14, 0.2, 0.12][index % 4], index === 0 ? 'fg' : 'soft', 0.03)),
        line(0.38, 0.19, 0.38, 0.82, 'faint'),
        ...appList(0.42, 0.2, 0.5, 7, 0.085),
        ...menuFooter(),
    ],
    grid: () => [
        ...menuSearch(),
        bar(0.05, 0.2, 0.18, 'fg', 0.03),
        bar(0.78, 0.2, 0.17, 'accent', 0.03),
        ...cells({x: 0.07, y: 0.27, cols: 6, rows: 2, cellW: 0.15, cellH: 0.15, size: 0.55,
            toneOf: (col, row) => (col === 0 && row === 0 ? 'accent' : 'faint')}),
        ...[0, 1].flatMap(row => [0, 1, 2, 3, 4, 5].map(col => bar(0.07 + col * 0.15, 0.36 + row * 0.15, 0.08, 'soft', 0.02))),
        bar(0.05, 0.6, 0.18, 'fg', 0.03),
        ...appList(0.07, 0.66, 0.6, 2, 0.085),
        ...menuFooter(),
    ],
    compact: () => [
        ...menuSearch(),
        bar(0.05, 0.19, 0.16, 'fg', 0.03),
        ...appList(0.07, 0.25, 0.7, 2, 0.08),
        bar(0.05, 0.43, 0.16, 'fg', 0.03),
        ...appList(0.07, 0.49, 0.7, 4, 0.08),
        ...menuFooter(),
    ],
});

/**
 * @param {string} layoutId - Uno de MENU_LAYOUTS.
 * @returns {Sketch}
 * @throws {RangeError} Si el diseno no existe.
 */
export function menuLayoutSketch(layoutId) {
    if (!MENU_LAYOUTS.includes(layoutId) || !MENU_SKETCHES[layoutId])
        throw new RangeError(`Diseno de menu sin boceto: ${layoutId}`);
    return {aspect: MENU_SKETCH_ASPECT, shapes: MENU_SKETCHES[layoutId]()};
}

/**
 * @param {string} type - Tipo de widget del catalogo.
 * @param {string} [variantId] - Modelo; si falta, el de por defecto del tipo.
 * @returns {Sketch} Con la proporcion del tamano por defecto del widget.
 * @throws {RangeError} Si el tipo o el modelo no tienen boceto.
 */
export function widgetVariantSketch(type, variantId) {
    const widgetType = WIDGET_TYPES.find(candidate => candidate.type === type);
    if (!widgetType)
        throw new RangeError(`Tipo de widget desconocido: ${type}`);
    const id = variantId ?? widgetType.variants[0].id;
    const build = WIDGET_SKETCHES[type]?.[id];
    if (!build)
        throw new RangeError(`Modelo sin boceto: ${type}/${id}`);
    const aspect = widgetType.defaultSize.w / widgetType.defaultSize.h;
    return {aspect, shapes: build(aspect)};
}
