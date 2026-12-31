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
 * @property {number} [stroke] - Grosor del trazo relativo al lado menor, si no es el normal.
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
        agenda: () => [
            bar(0.1, 0.1, 0.4, 'accent', 0.06),
            ...[0.28, 0.48, 0.68].flatMap((y, index) => [
                rect(0.1, y, 0.02, 0.14, 'accent', 0.5),
                bar(0.17, y + 0.01, [0.6, 0.45, 0.55][index], 'fg'),
                bar(0.17, y + 0.09, 0.25),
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
    tasks: {
        list: () => [
            bar(0.1, 0.1, 0.4, 'fg', 0.07),
            ...[0.3, 0.46, 0.62, 0.78].flatMap((y, index) => [
                rect(0.1, y, 0.07, 0.07, index < 2 ? 'accent' : 'soft', 0.2, index < 2),
                bar(0.23, y + 0.01, [0.5, 0.35, 0.6, 0.45][index], index < 2 ? 'faint' : 'fg'),
            ]),
        ],
        pending: () => [
            bar(0.1, 0.1, 0.4, 'fg', 0.07),
            ...[0.32, 0.52, 0.72].flatMap((y, index) => [
                rect(0.1, y, 0.07, 0.07, 'soft', 0.2, false),
                bar(0.23, y + 0.01, [0.6, 0.45, 0.5][index], 'fg'),
            ]),
        ],
        progress: () => [
            text(0.1, 0.42, '3/5', 0.26, {bold: true}),
            rect(0.1, 0.52, 0.8, 0.07, 'faint', 0.5),
            rect(0.1, 0.52, 0.48, 0.07, 'accent', 0.5),
            bar(0.1, 0.72, 0.6),
        ],
        next: () => [
            bar(0.1, 0.14, 0.4, 'accent', 0.06),
            text(0.1, 0.55, 'Compra', 0.2, {bold: true}),
            bar(0.1, 0.8, 0.35),
        ],
        sticky: () => [
            rect(0.06, 0.06, 0.88, 0.88, 'accent', 0.06),
            ...[0.22, 0.42, 0.62].flatMap((y, index) => [
                rect(0.14, y, 0.07, 0.07, 'fg', 0.2, index === 0),
                bar(0.27, y + 0.01, [0.5, 0.4, 0.55][index], 'fg'),
            ]),
        ],
    },
    battery: {
        list: () => [0.18, 0.44, 0.7].flatMap((y, index) => [
            circle(0.13, y + 0.04, 0.05, 'soft'),
            bar(0.23, y, 0.35),
            rect(0.23, y + 0.09, 0.67, 0.05, 'faint', 0.5),
            rect(0.23, y + 0.09, [0.55, 0.3, 0.6][index], 0.05, 'accent', 0.5),
        ]),
        rings: () => [0.2, 0.5, 0.8].flatMap((x, index) => [
            circle(x, 0.45, 0.16, 'faint', false),
            arc(x, 0.45, 0.16, 0, [0.8, 0.45, 0.9][index]),
            circle(x, 0.45, 0.05, 'soft'),
        ]),
        compact: () => [0.25, 0.45, 0.65].flatMap((y, index) => [
            circle(0.13, y + 0.02, 0.05, 'soft'),
            text(0.9, y + 0.06, ['82%', '45%', '90%'][index], 0.14, {align: 'right', bold: true}),
        ]),
        gauges: () => [0.2, 0.5, 0.8].flatMap((x, index) => [
            arc(x, 0.62, 0.17, -0.25, 0.25, 'faint'),
            arc(x, 0.62, 0.17, -0.25, -0.25 + [0.8, 0.45, 0.9][index] * 0.5),
            bar(x - 0.07, 0.8, 0.14),
        ]),
        primary: () => [
            circle(0.18, 0.2, 0.06, 'soft'),
            text(0.1, 0.66, '82%', 0.36, {bold: true}),
            rect(0.1, 0.78, 0.8, 0.06, 'faint', 0.5),
            rect(0.1, 0.78, 0.65, 0.06, 'accent', 0.5),
        ],
    },
    countdown: {
        days: () => [
            bar(0.3, 0.14, 0.4, 'accent', 0.06),
            text(0.5, 0.66, '42', 0.46, {align: 'center', bold: true}),
            bar(0.4, 0.78, 0.2),
        ],
        detailed: () => [
            bar(0.3, 0.16, 0.4, 'accent', 0.06),
            ...[0.2, 0.5, 0.8].flatMap((x, index) => [
                text(x, 0.6, ['42', '08', '15'][index], 0.26, {align: 'center', bold: true}),
                bar(x - 0.07, 0.72, 0.14),
            ]),
        ],
        minimal: () => [bar(0.1, 0.32, 0.5), text(0.1, 0.66, '42 d', 0.26, {bold: true})],
        weeks: () => [
            bar(0.3, 0.16, 0.4, 'accent', 0.06),
            ...[0.32, 0.68].flatMap((x, index) => [
                text(x, 0.62, ['6', '3'][index], 0.34, {align: 'center', bold: true}),
                bar(x - 0.1, 0.74, 0.2),
            ]),
        ],
        banner: () => [
            rect(0, 0, 1, 1, 'accent', 0.1),
            text(0.5, 0.56, '42', 0.36, {align: 'center', bold: true}),
            bar(0.25, 0.7, 0.5, 'fg'),
        ],
    },
    photos: {
        cover: () => [
            rect(0, 0, 1, 1, 'faint', 0.08),
            circle(0.75, 0.28, 0.09, 'accent'),
            line(0, 0.85, 0.35, 0.45, 'soft'),
            line(0.35, 0.45, 0.6, 0.75, 'soft'),
            line(0.6, 0.75, 0.75, 0.6, 'soft'),
            line(0.75, 0.6, 1, 0.85, 'soft'),
        ],
        contain: () => [
            rect(0.14, 0.18, 0.72, 0.64, 'faint', 0.04),
            circle(0.7, 0.36, 0.07, 'accent'),
            line(0.14, 0.75, 0.4, 0.45, 'soft'),
            line(0.4, 0.45, 0.62, 0.75, 'soft'),
        ],
        polaroid: () => [
            rect(0.2, 0.06, 0.6, 0.88, 'fg', 0.03),
            rect(0.25, 0.12, 0.5, 0.6, 'accent', 0.02),
            bar(0.35, 0.8, 0.3, 'faint'),
        ],
        caption: () => [rect(0, 0, 1, 0.78, 'faint', 0.06), circle(0.72, 0.28, 0.09, 'accent'), bar(0.1, 0.86, 0.5, 'fg')],
        framed: () => [
            rect(0.04, 0.05, 0.92, 0.9, 'accent', 0.05),
            rect(0.09, 0.12, 0.82, 0.76, 'faint', 0.03),
            line(0.09, 0.8, 0.4, 0.45, 'soft'),
            line(0.4, 0.45, 0.7, 0.8, 'soft'),
        ],
    },
    command: {
        text: () => [bar(0.1, 0.12, 0.35, 'accent', 0.06), ...textLines(0.1, 0.32, 0.8, 4, 0.14, 'fg')],
        terminal: () => [
            rect(0.04, 0.06, 0.92, 0.88, 'faint', 0.06),
            text(0.1, 0.3, '$ _', 0.16, {tone: 'accent', bold: true}),
            ...textLines(0.1, 0.42, 0.7, 3, 0.14),
        ],
        figure: () => [
            bar(0.3, 0.16, 0.4, 'accent', 0.06),
            text(0.5, 0.68, '128', 0.42, {align: 'center', bold: true}),
        ],
        centered: () => [bar(0.25, 0.3, 0.5, 'fg'), bar(0.3, 0.45, 0.4, 'fg'), bar(0.2, 0.6, 0.6, 'fg')],
        highlight: () => [rect(0, 0, 1, 1, 'accent', 0.1), ...textLines(0.12, 0.25, 0.76, 4, 0.14, 'fg')],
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

/** Lado de un icono de lista en los bocetos de menu, relativo al lado menor. */
const MENU_ICON = 0.055;
/** Alto de una linea de texto, relativo al lado menor. */
const MENU_TEXT = 0.026;
/** Grosor de los contornos finos (buscador, boton de apagar). */
const THIN_STROKE = 0.012;
/** Anchos relativos de las lineas de texto, para que no parezcan una tabla. */
const TEXT_WIDTHS = [0.7, 0.5, 0.62, 0.42];

/**
 * Piezas de los bocetos de menu para una proporcion dada. Los tamanos se
 * dan respecto al lado menor y se convierten a cada eje para que los
 * iconos salgan cuadrados en bocetos verticales y apaisados.
 *
 * @param {number} aspect - Ancho / alto del boceto.
 * @returns {object} Funciones que devuelven primitivas.
 */
function menuKit(aspect) {
    const sx = size => (aspect >= 1 ? size / aspect : size);
    const sy = size => (aspect >= 1 ? size : size * aspect);
    const toMinX = width => (aspect >= 1 ? width * aspect : width);
    const toMinY = height => (aspect >= 1 ? height : height / aspect);
    const searchH = sy(0.075);

    const square = (x, y, size, tone = 'soft') => rect(x, y, sx(size), sy(size), tone, 0.22);
    const textBar = (x, y, w, tone = 'soft') => rect(x, y, w, sy(MENU_TEXT), tone, 0.5);

    /**
     * Fila de lista: icono, texto y, si es una categoria navegable, flecha.
     */
    const listRow = (x, y, w, index, {arrow = false, accentFirst = false} = {}) => {
        const textX = x + sx(MENU_ICON) + sx(0.03);
        const textW = (x + w - textX - (arrow ? sx(0.06) : 0)) * TEXT_WIDTHS[index % TEXT_WIDTHS.length];
        const textY = y + (sy(MENU_ICON) - sy(MENU_TEXT)) / 2;
        const shapes = [square(x, y, MENU_ICON, accentFirst && index === 0 ? 'accent' : 'soft'), textBar(textX, textY, textW)];
        if (arrow)
            shapes.push(textBar(x + w - sx(0.035), textY, sx(0.035), 'fg'));
        return shapes;
    };

    return {
        searchH,
        square,
        textBar,
        heading: (x, y, w) => textBar(x, y, w, 'fg'),
        rows: (x, y, w, count, gap, options) =>
            Array.from({length: count}, (_, index) => listRow(x, y + index * gap, w, index, options)).flat(),
        labels: (x, y, w, count, gap) => Array.from({length: count}, (_, index) =>
            textBar(x, y + index * gap, w * TEXT_WIDTHS[index % TEXT_WIDTHS.length], index === 0 ? 'fg' : 'soft')),
        grid: (x, y, w, h, cols, rowCount, {accentFirst = true} = {}) => {
            const cellW = w / cols;
            const cellH = h / rowCount;
            const size = Math.min(toMinX(cellW), toMinY(cellH)) * 0.62;
            const shapes = [];
            for (let row = 0; row < rowCount; row++) {
                for (let col = 0; col < cols; col++) {
                    const tone = accentFirst && row === 0 && col === 0 ? 'accent' : 'soft';
                    shapes.push(square(x + col * cellW + (cellW - sx(size)) / 2, y + row * cellH + (cellH - sy(size)) / 2, size, tone));
                }
            }
            return shapes;
        },
        search: (x, y, w) => [
            {...rect(x, y, w, searchH, 'soft', 0.5, false), stroke: THIN_STROKE},
            {...circle(x + sx(0.04), y + searchH / 2, 0.012, 'soft', false), stroke: THIN_STROKE},
        ],
        power: (x, y) => ({...circle(x, y, 0.024, 'fg', false), stroke: THIN_STROKE}),
        avatar: (x, y, r) => circle(x, y, r, 'accent'),
        dotsRow: (x, y, count, step) => Array.from({length: count}, (_, index) => circle(x + index * step, y, 0.02, 'soft')),
        dotsCol: (x, y, count, step, tone = 'soft') => Array.from({length: count}, (_, index) => circle(x, y + index * step, 0.02, tone)),
        hline: (x, x2, y) => line(x, y, x2, y, 'faint'),
        vline: (x, y, y2) => line(x, y, x, y2, 'faint'),
        panel: (x, y, w, h) => rect(x, y, w, h, 'faint', 0.08),
        // Pestana o boton de barra inferior: icono con su nombre debajo.
        tab: (cx, y, accent) => [
            square(cx - sx(0.05) / 2, y, 0.05, accent ? 'accent' : 'soft'),
            textBar(cx - sx(0.08) / 2, y + sy(0.07), sx(0.08)),
        ],
        // Barra de usuario: avatar, nombre y botones a la derecha.
        userBar: (y, buttons) => [
            line(0.04, y - sy(0.05), 0.96, y - sy(0.05), 'faint'),
            circle(0.04 + sx(0.035), y, 0.03, 'accent'),
            textBar(0.04 + sx(0.09), y - sy(MENU_TEXT) / 2, sx(0.16), 'fg'),
            ...Array.from({length: buttons}, (_, index) => circle(0.96 - sx(0.03) - index * sx(0.075), y, 0.02, 'soft')),
        ],
    };
}

/**
 * Boceto de cada diseno: proporcion y dibujo. Cada uno coloca las mismas
 * partes en el mismo sitio que el menu real (core/appMenuModel.js) y sigue
 * la forma del boceto del diseno de ArcMenu equivalente.
 */
const MENU_SKETCHES = Object.freeze({
    'classic': {aspect: 0.75, draw: k => [
        ...k.search(0.05, 0.04, 0.76), k.power(0.9, 0.04 + k.searchH / 2),
        k.vline(0.5, 0.16, 0.96),
        ...k.rows(0.05, 0.17, 0.42, 7, 0.075, {accentFirst: true}),
        k.hline(0.05, 0.46, 0.7),
        ...k.rows(0.05, 0.73, 0.42, 2, 0.075),
        ...k.dotsRow(0.09, 0.93, 3, 0.1),
        ...k.rows(0.54, 0.17, 0.42, 10, 0.075),
    ]},
    'sidebar-places': {aspect: 0.78, draw: k => [
        ...k.rows(0.05, 0.05, 0.53, 9, 0.085, {arrow: true, accentFirst: true}),
        ...k.search(0.05, 0.87, 0.53),
        k.vline(0.62, 0.03, 0.97),
        k.avatar(0.7, 0.08, 0.035), k.heading(0.76, 0.07, 0.17),
        ...k.rows(0.67, 0.17, 0.29, 5, 0.07),
        k.hline(0.67, 0.95, 0.53),
        ...k.rows(0.67, 0.57, 0.29, 3, 0.07),
        ...k.dotsRow(0.71, 0.93, 3, 0.1),
    ]},
    'categories-right': {aspect: 0.73, draw: k => [
        ...k.search(0.05, 0.04, 0.76), k.power(0.9, 0.04 + k.searchH / 2),
        ...k.labels(0.06, 0.18, 0.34, 8, 0.075),
        k.vline(0.44, 0.16, 0.96),
        ...k.rows(0.49, 0.17, 0.47, 10, 0.075),
    ]},
    'categories-hover': {aspect: 0.82, draw: k => [
        k.panel(0.04, 0.045, 0.36, 0.05),
        ...k.labels(0.06, 0.06, 0.32, 9, 0.08),
        k.vline(0.44, 0.04, 0.84),
        ...k.rows(0.49, 0.05, 0.47, 10, 0.075),
        k.hline(0.04, 0.96, 0.88),
        k.heading(0.06, 0.92, 0.22),
    ]},
    'rail-categories': {aspect: 0.9, draw: k => [
        k.panel(0.02, 0.03, 0.12, 0.94),
        ...[0, 1, 2, 3, 4, 5].map(index => k.square(0.05, 0.06 + index * 0.08, 0.06, index === 0 ? 'accent' : 'soft')),
        ...[0, 1, 2].map(index => k.square(0.05, 0.75 + index * 0.075, 0.05)),
        ...k.search(0.18, 0.04, 0.78),
        ...k.rows(0.18, 0.16, 0.34, 9, 0.08, {accentFirst: true}),
        k.vline(0.55, 0.15, 0.96),
        ...k.rows(0.59, 0.16, 0.37, 10, 0.08),
    ]},
    'header-categories': {aspect: 0.73, draw: k => [
        k.avatar(0.1, 0.07, 0.035), k.heading(0.16, 0.06, 0.2),
        ...k.dotsRow(0.66, 0.07, 4, 0.09),
        ...k.search(0.05, 0.13, 0.9),
        ...k.rows(0.05, 0.25, 0.42, 9, 0.075, {accentFirst: true}),
        k.vline(0.5, 0.24, 0.96),
        ...k.rows(0.54, 0.25, 0.42, 9, 0.075),
    ]},
    'grid': {aspect: 1, draw: k => [
        ...k.search(0.05, 0.04, 0.9),
        k.heading(0.07, 0.15, 0.13), k.textBar(0.79, 0.15, 0.14),
        ...k.grid(0.06, 0.2, 0.88, 0.33, 6, 3),
        k.heading(0.07, 0.57, 0.16),
        ...k.rows(0.07, 0.63, 0.4, 2, 0.08),
        ...k.rows(0.52, 0.63, 0.4, 2, 0.08),
        ...k.userBar(0.91, 4),
    ]},
    'pinned-list': {aspect: 0.83, draw: k => [
        ...k.search(0.05, 0.04, 0.9),
        k.heading(0.07, 0.15, 0.15), k.textBar(0.76, 0.15, 0.17),
        ...k.grid(0.06, 0.2, 0.88, 0.6, 4, 5),
        ...k.userBar(0.91, 4),
    ]},
    'header-grid': {aspect: 1.1, draw: k => [
        k.avatar(0.07, 0.075, 0.035), k.heading(0.12, 0.065, 0.15),
        ...k.search(0.45, 0.04, 0.5),
        k.hline(0.03, 0.97, 0.15),
        ...k.rows(0.04, 0.19, 0.36, 8, 0.075, {accentFirst: true}),
        k.hline(0.04, 0.4, 0.86),
        ...k.dotsRow(0.08, 0.92, 3, 0.07),
        k.vline(0.43, 0.15, 0.97),
        ...k.grid(0.47, 0.19, 0.49, 0.62, 4, 4),
    ]},
    'rail-grid': {aspect: 0.93, draw: k => [
        k.panel(0.02, 0.03, 0.12, 0.94),
        k.avatar(0.08, 0.6, 0.025),
        ...k.dotsCol(0.08, 0.68, 4, 0.075),
        k.avatar(0.57, 0.12, 0.075), k.heading(0.5, 0.22, 0.14),
        ...k.search(0.2, 0.28, 0.74),
        ...k.grid(0.2, 0.39, 0.74, 0.57, 5, 5),
    ]},
    'tabs': {aspect: 0.7, draw: k => [
        k.avatar(0.11, 0.07, 0.04), k.heading(0.2, 0.06, 0.24),
        k.hline(0.04, 0.96, 0.13),
        ...k.search(0.05, 0.16, 0.9),
        ...k.rows(0.05, 0.27, 0.9, 7, 0.075, {arrow: true, accentFirst: true}),
        k.hline(0.04, 0.96, 0.82),
        ...[0.14, 0.32, 0.5, 0.68, 0.86].flatMap((cx, index) => k.tab(cx, 0.85, index === 1)),
    ]},
    'folders': {aspect: 1.33, draw: k => [
        ...k.search(0.3, 0.05, 0.4),
        ...k.grid(0.08, 0.17, 0.84, 0.58, 5, 3),
        k.hline(0.04, 0.96, 0.79),
        ...[0.18, 0.34, 0.5, 0.66, 0.82].flatMap((cx, index) => k.tab(cx, 0.83, index === 0)),
    ]},
    'two-column': {aspect: 1.05, draw: k => [
        ...k.search(0.04, 0.04, 0.56),
        ...k.grid(0.04, 0.15, 0.56, 0.8, 5, 5),
        k.vline(0.64, 0.03, 0.97),
        k.avatar(0.71, 0.08, 0.035), k.heading(0.76, 0.07, 0.16),
        ...k.rows(0.68, 0.17, 0.28, 5, 0.07),
        k.hline(0.68, 0.95, 0.53),
        ...k.rows(0.68, 0.57, 0.28, 3, 0.07),
        ...k.dotsRow(0.72, 0.93, 3, 0.09),
    ]},
    'sleek': {aspect: 1.05, draw: k => [
        ...k.search(0.04, 0.04, 0.56),
        k.heading(0.05, 0.15, 0.12), k.textBar(0.46, 0.15, 0.14),
        ...k.grid(0.04, 0.2, 0.56, 0.76, 3, 4),
        k.vline(0.64, 0.03, 0.97),
        k.avatar(0.8, 0.11, 0.065), k.heading(0.73, 0.21, 0.14),
        ...k.rows(0.68, 0.29, 0.28, 6, 0.075),
        k.power(0.8, 0.92),
    ]},
    'icon-categories': {aspect: 0.56, draw: k => [
        k.panel(0.02, 0.02, 0.17, 0.96),
        k.avatar(0.105, 0.06, 0.04),
        ...k.dotsCol(0.105, 0.15, 6, 0.065),
        ...k.dotsCol(0.105, 0.81, 3, 0.065),
        ...k.rows(0.26, 0.04, 0.7, 10, 0.075, {arrow: true, accentFirst: true}),
        ...k.search(0.26, 0.89, 0.7),
    ]},
    'dash': {aspect: 1.3, draw: k => [
        ...k.search(0.05, 0.05, 0.9),
        ...k.grid(0.1, 0.18, 0.8, 0.58, 5, 3),
        k.hline(0.04, 0.96, 0.8),
        ...[0.26, 0.38, 0.5, 0.62, 0.74].map((cx, index) => k.square(cx - 0.03, 0.85, 0.08, index === 0 ? 'accent' : 'soft')),
    ]},
    'rail-list-tiles': {aspect: 1.07, draw: k => [
        k.panel(0.02, 0.03, 0.08, 0.94),
        k.avatar(0.06, 0.62, 0.025),
        ...k.dotsCol(0.06, 0.7, 3, 0.08),
        ...k.rows(0.14, 0.04, 0.38, 9, 0.075),
        ...k.search(0.14, 0.87, 0.38),
        k.vline(0.55, 0.03, 0.97),
        k.heading(0.59, 0.05, 0.12),
        ...k.grid(0.58, 0.11, 0.38, 0.84, 3, 5),
    ]},
    'zest': {aspect: 0.9, draw: k => [
        k.avatar(0.09, 0.07, 0.04),
        ...k.rows(0.04, 0.16, 0.24, 6, 0.07),
        ...k.dotsRow(0.07, 0.92, 3, 0.08),
        k.vline(0.3, 0.03, 0.97),
        ...k.rows(0.34, 0.05, 0.3, 9, 0.08, {accentFirst: true}),
        k.vline(0.65, 0.04, 0.8),
        ...k.rows(0.68, 0.05, 0.28, 9, 0.08),
        ...k.search(0.34, 0.87, 0.53), k.power(0.93, 0.87 + k.searchH / 2),
    ]},
    'centered-grid': {aspect: 1.2, draw: k => [
        ...k.search(0.25, 0.05, 0.5),
        ...k.grid(0.06, 0.18, 0.88, 0.78, 5, 3),
    ]},
    'paged-grid': {aspect: 1.25, draw: k => [
        ...k.search(0.05, 0.04, 0.74),
        k.square(0.84, 0.045, 0.06, 'accent'), k.square(0.91, 0.045, 0.06),
        ...k.grid(0.06, 0.17, 0.88, 0.66, 5, 3),
        ...[0.45, 0.5, 0.55].map((x, index) => circle(x, 0.91, 0.015, index === 0 ? 'accent' : 'soft')),
    ]},
    'overview': {aspect: 1.33, draw: k => [
        ...k.grid(0.06, 0.06, 0.88, 0.78, 6, 4),
        ...[0.46, 0.5, 0.54].map((x, index) => circle(x, 0.91, 0.015, index === 0 ? 'accent' : 'soft')),
    ]},
    'runner': {aspect: 2, draw: k => [
        ...k.search(0.08, 0.1, 0.84),
        ...k.rows(0.1, 0.34, 0.8, 4, 0.15, {accentFirst: true}),
    ]},
    'raven': {aspect: 0.6, draw: k => [
        k.panel(0.02, 0.02, 0.15, 0.96),
        k.avatar(0.095, 0.06, 0.04),
        ...k.dotsCol(0.095, 0.14, 3, 0.065),
        ...k.dotsCol(0.095, 0.81, 3, 0.065),
        ...k.search(0.22, 0.04, 0.74),
        ...k.dotsCol(0.27, 0.17, 8, 0.08, 'soft'),
        k.vline(0.34, 0.15, 0.97),
        ...k.grid(0.37, 0.15, 0.59, 0.82, 3, 6),
    ]},
    'compact': {aspect: 0.75, draw: k => [
        ...k.search(0.05, 0.04, 0.9),
        k.heading(0.06, 0.16, 0.2),
        ...k.rows(0.06, 0.21, 0.88, 2, 0.075, {accentFirst: true}),
        k.heading(0.06, 0.39, 0.16),
        ...k.rows(0.06, 0.44, 0.88, 5, 0.075),
        ...k.userBar(0.92, 3),
    ]},
});

/**
 * @param {string} layoutId - Uno de MENU_LAYOUTS.
 * @returns {Sketch} Con la proporcion propia del diseno.
 * @throws {RangeError} Si el diseno no existe.
 */
export function menuLayoutSketch(layoutId) {
    const entry = MENU_LAYOUTS.includes(layoutId) ? MENU_SKETCHES[layoutId] : undefined;
    if (!entry)
        throw new RangeError(`Diseno de menu sin boceto: ${layoutId}`);
    return {aspect: entry.aspect, shapes: entry.draw(menuKit(entry.aspect))};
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
