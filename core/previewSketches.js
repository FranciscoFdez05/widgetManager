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

import {layoutSpec, MENU_LAYOUTS} from './appMenuModel.js';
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
        binary: () => [0.14, 0.27, 0.43, 0.56, 0.72, 0.85].flatMap((x, col) => {
            const bits = [2, 4, 3, 4, 3, 4][col];
            return Array.from({length: bits}, (_, bit) => circle(x, 0.84 - (bits - 1 - bit) * 0.22,
                0.075, (col + bit) % 3 === 0 ? 'accent' : 'faint'));
        }),
        words: () => [
            text(0.08, 0.36, 'Son las doce', 0.22, {bold: true}),
            text(0.08, 0.66, 'y media', 0.22, {bold: true, tone: 'accent'}),
            bar(0.08, 0.8, 0.3),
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
        year: () => [
            bar(0.1, 0.12, 0.4, 'fg', 0.06),
            text(0.1, 0.5, '342', 0.26, {bold: true}),
            bar(0.1, 0.58, 0.35),
            rect(0.1, 0.72, 0.8, 0.06, 'faint', 0.5),
            rect(0.1, 0.72, 0.75, 0.06, 'accent', 0.5),
            text(0.9, 0.92, '94%', 0.1, {align: 'right', tone: 'soft'}),
        ],
        strip: () => [
            bar(0.1, 0.1, 0.4, 'fg', 0.06),
            ...[0.26, 0.42, 0.58, 0.74].flatMap((y, index) => [
                rect(0.08, y, 0.84, 0.12, index === 0 ? 'accent' : 'faint', 0.3),
                bar(0.14, y + 0.035, [0.2, 0.3, 0.25, 0.28][index], index === 0 ? 'fg' : 'soft'),
            ]),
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
        sticky: () => [
            rect(0.06, 0.06, 0.88, 0.88, 'accent', 0.06),
            ...textLines(0.14, 0.2, 0.72, 5, 0.13, 'fg'),
        ],
        titled: () => [
            bar(0.1, 0.1, 0.25, 'soft', 0.05),
            text(0.1, 0.38, 'Compra', 0.18, {bold: true}),
            ...textLines(0.1, 0.5, 0.8, 3, 0.12),
        ],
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
        graph: () => [
            bar(0.08, 0.1, 0.2),
            text(0.92, 0.16, '35%', 0.12, {align: 'right', bold: true}),
            line(0.08, 0.86, 0.92, 0.86, 'faint'),
            ...[[0.08, 0.7], [0.22, 0.55], [0.36, 0.62], [0.5, 0.4], [0.64, 0.5], [0.78, 0.3], [0.92, 0.45]]
                .map(([x, y], index, points) => (index === 0 ? null : line(points[index - 1][0], points[index - 1][1], x, y, 'accent')))
                .filter(Boolean),
        ],
        gauges: () => [0.2, 0.5, 0.8].flatMap((x, index) => [
            arc(x, 0.62, 0.17, -0.25, 0.25, 'faint'),
            arc(x, 0.62, 0.17, -0.25, -0.25 + [0.35, 0.6, 0.45][index] * 0.5),
            bar(x - 0.07, 0.8, 0.14),
        ]),
        stackedRings: () => [0.2, 0.5, 0.8].flatMap((y, index) => [
            circle(0.5, y, 0.13, 'faint', false),
            arc(0.5, y, 0.13, 0, [0.35, 0.6, 0.45][index]),
            bar(0.47, y - 0.03, 0.06, 'fg', 0.03),
            bar(0.48, y + 0.02, 0.04, 'soft', 0.03),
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
        controls: () => [
            bar(0.3, 0.2, 0.4, 'soft', 0.07),
            ...mediaControls(0.5, 0.6, 0.12),
        ],
        text: () => [
            bar(0.08, 0.25, 0.6, 'fg', 0.12),
            bar(0.08, 0.5, 0.4, 'accent', 0.08),
            bar(0.08, 0.68, 0.3, 'soft', 0.07),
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
        detailed: () => [
            circle(0.2, 0.3, 0.12, 'accent'),
            text(0.92, 0.38, '21°', 0.26, {align: 'right', bold: true}),
            ...[0.62, 0.76, 0.9].flatMap(y => [bar(0.08, y - 0.03, 0.3), bar(0.7, y - 0.03, 0.22, 'fg')]),
        ],
        minimal: () => [
            text(0.08, 0.62, '21°', 0.5, {bold: true}),
            bar(0.08, 0.78, 0.3, 'accent'),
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
        moon: () => [
            circle(0.3, 0.5, 0.3, 'faint'),
            arc(0.3, 0.5, 0.3, 0, 0.5, 'soft'),
            bar(0.62, 0.36, 0.3, 'fg', 0.08),
            bar(0.62, 0.52, 0.2, 'accent'),
            bar(0.62, 0.64, 0.24),
        ],
        times: () => [0.24, 0.5, 0.76].flatMap((y, index) => [
            bar(0.08, y - 0.03, 0.32),
            text(0.92, y + 0.06, ['07:42', '17:51', '10h 9m'][index], 0.16, {align: 'right', bold: true,
                tone: index === 2 ? 'accent' : 'fg'}),
        ]),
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
        compact: () => [
            bar(0.08, 0.08, 0.35, 'fg', 0.06),
            ...[0.26, 0.38, 0.5, 0.62, 0.74, 0.86].flatMap((y, index) => [
                bar(0.08, y, [0.66, 0.56, 0.62, 0.5][index % 4], 'fg', 0.045),
                bar(0.82, y, 0.1, 'faint', 0.045),
            ]),
        ],
        featured: () => [
            bar(0.08, 0.08, 0.35, 'fg', 0.06),
            rect(0.08, 0.2, 0.84, 0.32, 'faint', 0.1),
            ...textLines(0.13, 0.28, 0.7, 2, 0.1, 'fg'),
            ...[0.62, 0.74, 0.86].map((y, index) => bar(0.08, y, [0.8, 0.65, 0.72][index], 'soft', 0.045)),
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
        streak: () => [
            text(0.3, 0.62, '12', 0.5, {align: 'center', bold: true, tone: 'accent'}),
            bar(0.18, 0.76, 0.24),
            text(0.75, 0.48, '38', 0.22, {align: 'center', bold: true}),
            bar(0.65, 0.6, 0.2),
        ],
        week: () => [0.08, 0.21, 0.34, 0.47, 0.6, 0.73, 0.86].flatMap((x, index) => [
            rect(x, 0.2, 0.09, 0.5, ['faint', 'accent', 'soft', 'accent', 'faint', 'soft', 'accent'][index], 0.15),
            bar(x + 0.01, 0.82, 0.07),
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
        bar: () => [
            bar(0.12, 0.2, 0.4, 'accent', 0.06),
            text(0.12, 0.55, '25:00', 0.22, {bold: true}),
            rect(0.12, 0.7, 0.76, 0.08, 'faint', 0.5),
            rect(0.12, 0.7, 0.3, 0.08, 'accent', 0.5),
        ],
        sessions: () => [
            text(0.5, 0.45, '25:00', 0.24, {align: 'center', bold: true}),
            bar(0.3, 0.55, 0.4, 'accent', 0.05),
            ...[0.32, 0.44, 0.56, 0.68].map((x, index) => circle(x, 0.78, 0.045, index < 2 ? 'accent' : 'faint')),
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
        primary: () => [
            text(0.08, 0.42, '09:30', 0.3, {bold: true}),
            bar(0.08, 0.52, 0.25, 'accent'),
            ...[0.7, 0.84].flatMap((y, index) => [
                bar(0.08, y - 0.02, 0.3),
                text(0.92, y + 0.04, ['04:30', '17:30'][index], 0.11, {align: 'right', bold: true}),
            ]),
        ],
        daynight: () => [0.2, 0.45, 0.7].flatMap((y, index) => [
            circle(0.12, y + 0.05, 0.06, index === 1 ? 'soft' : 'accent'),
            bar(0.22, y, 0.3, 'fg', 0.06),
            text(0.92, y + 0.1, ['09:30', '04:30', '17:30'][index], 0.15, {align: 'right', bold: true}),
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

/** Separacion vertical entre filas de aplicaciones en los bocetos compuestos. */
const SKETCH_ROW_GAP = 0.085;

/**
 * Iconos de partes (favoritos, lugares, accesos, sesion) en fila o columna.
 *
 * @param {Array<string>} parts
 * @param {(index: number) => {x: number, y: number}} placeAt
 * @returns {Array<SketchShape>}
 */
function partDots(parts, placeAt) {
    const counts = {favorites: 3, places: 2, quicklinks: 2, session: 2};
    const tones = parts.filter(part => part !== 'user')
        .flatMap(part => Array(counts[part] ?? 0).fill(part === 'favorites' ? 'accent' : 'soft'));
    return tones.map((tone, index) => {
        const {x, y} = placeAt(index);
        return circle(x, y, 0.018, tone);
    });
}

/**
 * Barra horizontal de partes (cabecera o pie) entre `left` y `right`.
 *
 * @param {Array<string>} parts
 * @param {number} left
 * @param {number} right
 * @param {number} y - Centro vertical.
 * @returns {Array<SketchShape>}
 */
function partsStrip(parts, left, right, y) {
    const shapes = [];
    if (parts.includes('user'))
        shapes.push(circle(left + 0.03, y, 0.025, 'accent'), bar(left + 0.07, y - 0.015, 0.15, 'fg', 0.03));
    const dots = partDots(parts, index => ({x: right - 0.03 - index * 0.055, y}));
    return shapes.concat(dots);
}

/**
 * Zona principal de un boceto compuesto segun `spec.main`.
 *
 * @param {import('./appMenuModel.js').MenuLayoutSpec} spec
 * @param {{left: number, right: number, top: number, bottom: number}} box
 * @param {boolean} byCategory - Muestra una categoria (lista o rejilla).
 * @returns {Array<SketchShape>}
 */
function sketchMain(spec, {left, right, top, bottom}, byCategory) {
    const width = right - left;
    const height = bottom - top;
    const rowsFit = count => Math.max(1, Math.min(count, Math.floor(height / SKETCH_ROW_GAP)));
    const cellSize = spec.largeIcons ? 0.2 : 0.14;
    const grid = (x, y, w, h, toneOf) => cells({
        x, y, cols: Math.max(1, Math.floor(w / cellSize)), rows: Math.max(1, Math.floor(h / (cellSize * 1.2))),
        cellW: cellSize, cellH: cellSize * 1.2, size: 0.6, toneOf,
    });
    const firstAccent = (col, row) => (col === 0 && row === 0 ? 'accent' : 'faint');
    const header = (y, withLink) => [bar(left, y, 0.15, 'fg', 0.03), ...(withLink ? [bar(right - 0.15, y, 0.15, 'accent', 0.03)] : [])];

    switch (byCategory ? spec.main === 'grid' ? 'grid' : 'list' : spec.main) {
    case 'grid':
        return grid(left + 0.01, top + 0.01, width, height, firstAccent);
    case 'home':
        return [
            ...header(top, true),
            ...grid(left + 0.01, top + 0.06, width, Math.min(0.34, height * 0.5), firstAccent),
            bar(left, top + 0.06 + Math.min(0.34, height * 0.5) + 0.02, 0.15, 'fg', 0.03),
        ];
    case 'pinned-list':
        return [...header(top, true), ...appList(left + 0.01, top + 0.07, width, rowsFit(8) - 1, SKETCH_ROW_GAP)];
    case 'tiles': {
        const middle = left + width / 2;
        return [
            ...appList(left + 0.01, top + 0.01, width / 2 - 0.04, rowsFit(8), SKETCH_ROW_GAP),
            line(middle, top, middle, bottom, 'faint'),
            ...grid(middle + 0.03, top + 0.01, width / 2 - 0.03, height, firstAccent),
        ];
    }
    case 'folders':
        return grid(left + 0.01, top + 0.01, width, height, (col, row) => (row === 0 && col < 2 ? 'soft' : 'faint'));
    case 'tabs':
        return grid(left + 0.01, top + 0.01, width, height, firstAccent);
    case 'sections':
        return [bar(left, top, 0.15, 'fg', 0.03), ...appList(left + 0.01, top + 0.06, width, rowsFit(8) - 1, SKETCH_ROW_GAP)];
    default:
        return appList(left + 0.01, top + 0.01, width, rowsFit(8), SKETCH_ROW_GAP);
    }
}

/**
 * Boceto montado a partir de la especificacion del diseno, con las mismas
 * partes y en el mismo sitio que el menu real.
 *
 * @param {import('./appMenuModel.js').MenuLayoutSpec} spec
 * @returns {Array<SketchShape>}
 */
function specSketch(spec) {
    const shapes = [];
    let left = 0.05;
    let right = 0.95;
    let top = 0.05;
    let bottom = 0.95;

    if (spec.geometry === 'side')
        shapes.push(rect(0.97, 0.05, 0.02, 0.9, 'accent', 0.5));
    if (spec.rail) {
        shapes.push(rect(0.02, 0.05, 0.07, 0.9, 'faint', 0.1));
        if (spec.rail.includes('user'))
            shapes.push(circle(0.055, 0.1, 0.022, 'accent'));
        const icons = spec.rail.filter(part => part !== 'session');
        shapes.push(...partDots(icons, index => ({x: 0.055, y: 0.18 + index * 0.075})));
        if (spec.rail.includes('session'))
            shapes.push(...partDots(['session'], index => ({x: 0.055, y: 0.89 - index * 0.075})));
        left = 0.12;
    }
    if (spec.header) {
        shapes.push(...partsStrip(spec.header, left, right, 0.09), line(left, 0.15, right, 0.15, 'faint'));
        top = 0.18;
    }
    if (spec.footer) {
        shapes.push(line(left, 0.86, right, 0.86, 'faint'), ...partsStrip(spec.footer, left, right, 0.92));
        bottom = 0.83;
    }
    if (spec.search === 'top') {
        shapes.push(rect(left, top, right - left, 0.08, 'faint', 0.5), circle(left + 0.04, top + 0.04, 0.018, 'soft', false));
        top += 0.11;
    } else if (spec.search === 'bottom') {
        shapes.push(rect(left, bottom - 0.08, right - left, 0.08, 'faint', 0.5),
            circle(left + 0.04, bottom - 0.04, 0.018, 'soft', false));
        bottom -= 0.11;
    }
    if (spec.main === 'tabs') {
        shapes.push(...[0, 1, 2].map(index => rect(left + index * ((right - left) / 3) + 0.02, bottom - 0.06,
            (right - left) / 3 - 0.04, 0.06, index === 0 ? 'accent' : 'faint', 0.3)));
        bottom -= 0.09;
    }
    if (spec.column) {
        const x = right - 0.24;
        shapes.push(line(x, top, x, bottom, 'faint'));
        let y = top + 0.03;
        if (spec.column.includes('user')) {
            shapes.push(circle(x + 0.05, y + 0.02, 0.025, 'accent'), bar(x + 0.09, y + 0.005, 0.12, 'fg', 0.03));
            y += 0.09;
        }
        const rows = spec.column.filter(part => part === 'places' || part === 'quicklinks').length * 2;
        for (let index = 0; index < rows && y < bottom - 0.12; index++, y += 0.07)
            shapes.push(rect(x + 0.03, y, 0.03, 0.04, 'faint', 0.3), bar(x + 0.08, y + 0.01, 0.12, 'soft', 0.025));
        if (spec.column.includes('session'))
            shapes.push(...partDots(['session'], index => ({x: x + 0.05 + index * 0.06, y: bottom - 0.04})));
        right = x - 0.03;
    }
    if (spec.viewToggle) {
        shapes.push(circle(right - 0.03, top + 0.02, 0.018, 'accent'), circle(right - 0.09, top + 0.02, 0.018, 'soft'));
        top += 0.06;
    }

    const categories = spec.categories;
    if (categories?.side === 'top') {
        shapes.push(...[0, 1, 2, 3].map(index => rect(left + index * 0.14, top, 0.12, 0.05, index === 0 ? 'accent' : 'faint', 0.5)));
        top += 0.08;
    } else if (categories) {
        const iconsOnly = categories.style === 'icon';
        const width = iconsOnly ? 0.07 : 0.22;
        const x = categories.side === 'left' ? left : right - width;
        const count = Math.floor((bottom - top) / 0.08);
        for (let index = 0; index < count; index++) {
            const y = top + 0.01 + index * 0.08;
            const tone = index === 0 ? 'fg' : 'soft';
            shapes.push(iconsOnly
                ? circle(x + 0.035, y + 0.02, 0.02, index === 0 ? 'accent' : 'soft')
                : bar(x + 0.02, y, [0.16, 0.12, 0.18, 0.1][index % 4], tone, 0.03));
        }
        if (categories.hover)
            shapes.push(rect(x, top, width, 0.06, 'faint', 0.3));
        const edge = categories.side === 'left' ? x + width + 0.015 : x - 0.015;
        shapes.push(line(edge, top, edge, bottom, 'faint'));
        if (categories.side === 'left')
            left = x + width + 0.04;
        else
            right = x - 0.04;
    }

    const byCategory = Boolean(categories) && !spec.viewToggle;
    return shapes.concat(sketchMain(spec, {left, right, top, bottom}, byCategory));
}

/** Bocetos de los disenos que no son un menu compuesto. */
const SPECIAL_MENU_SKETCHES = Object.freeze({
    overview: () => [
        ...cells({x: 0.1, y: 0.08, cols: 6, rows: 4, cellW: 0.14, cellH: 0.2, size: 0.55,
            toneOf: (col, row) => (col === 0 && row === 0 ? 'accent' : 'faint')}),
        ...[0.46, 0.5, 0.54].map((x, index) => circle(x, 0.92, 0.015, index === 0 ? 'accent' : 'soft')),
    ],
    runner: () => [
        rect(0.15, 0.12, 0.7, 0.1, 'faint', 0.5),
        circle(0.2, 0.17, 0.02, 'soft', false),
        bar(0.24, 0.155, 0.2, 'fg', 0.03),
        ...appList(0.18, 0.3, 0.6, 4, SKETCH_ROW_GAP),
    ],
});

/**
 * @param {string} layoutId - Uno de MENU_LAYOUTS.
 * @returns {Sketch}
 * @throws {RangeError} Si el diseno no existe.
 */
export function menuLayoutSketch(layoutId) {
    if (!MENU_LAYOUTS.includes(layoutId))
        throw new RangeError(`Diseno de menu sin boceto: ${layoutId}`);
    const build = MENU_SKETCHES[layoutId] ?? SPECIAL_MENU_SKETCHES[layoutId] ?? (() => specSketch(layoutSpec(layoutId)));
    return {aspect: MENU_SKETCH_ASPECT, shapes: build()};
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
