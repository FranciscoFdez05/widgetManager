/**
 * Dibujo con Cairo (GTK 4) de los bocetos de `core/previewSketches.js`
 * para las galerias de preferencias.
 */

import Cairo from 'cairo';
import Gtk from 'gi://Gtk';

import {hexToRgb} from '../core/theme.js';

/** Opacidad de cada tono sobre el color del texto (el acento va opaco). */
const TONE_ALPHA = Object.freeze({fg: 1, soft: 0.55, faint: 0.16, accent: 1});
const PADDING_PX = 4;
const CARD_RADIUS_RATIO = 0.08;
const STROKE_RATIO = 0.05;
const LINE_RATIO = 0.018;

/**
 * @typedef {object} SketchPalette
 * @property {string} background - `#rrggbb` del fondo del boceto.
 * @property {string} foreground - `#rrggbb` del texto.
 * @property {string} accent - `#rrggbb` del acento.
 */

/**
 * Crea un area que dibuja un boceto ajustado a su tamano sin deformarlo.
 *
 * @param {import('../core/previewSketches.js').Sketch} sketch
 * @param {() => SketchPalette} getPalette - Se consulta en cada dibujado
 *     para reflejar los colores actuales.
 * @param {{width: number, height: number}} size - Tamano pedido en pixeles.
 * @returns {Gtk.DrawingArea}
 */
export function createSketchView(sketch, getPalette, {width, height}) {
    const area = new Gtk.DrawingArea({content_width: width, content_height: height});
    area.set_draw_func((_area, cr, areaWidth, areaHeight) => {
        try {
            drawSketch(cr, sketch, getPalette(), areaWidth, areaHeight);
        } finally {
            // Libera el contexto en el momento: si no, GJS lo retiene hasta
            // la siguiente recoleccion de basura.
            cr.$dispose();
        }
    });
    return area;
}

/**
 * @param {object} cr - Contexto de Cairo.
 * @param {import('../core/previewSketches.js').Sketch} sketch
 * @param {SketchPalette} palette
 * @param {number} areaWidth
 * @param {number} areaHeight
 */
function drawSketch(cr, sketch, palette, areaWidth, areaHeight) {
    const box = fitBox(sketch.aspect, areaWidth - 2 * PADDING_PX, areaHeight - 2 * PADDING_PX);
    if (box.width <= 0 || box.height <= 0)
        return;
    box.x += PADDING_PX;
    box.y += PADDING_PX;

    roundedRect(cr, box.x, box.y, box.width, box.height, Math.min(box.width, box.height) * CARD_RADIUS_RATIO);
    setSource(cr, palette.background, 1);
    cr.fill();

    for (const shape of sketch.shapes)
        drawShape(cr, shape, box, palette);
}

/**
 * Rectangulo mas grande con la proporcion pedida que cabe en el area.
 *
 * @param {number} aspect
 * @param {number} width
 * @param {number} height
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function fitBox(aspect, width, height) {
    if (width <= 0 || height <= 0)
        return {x: 0, y: 0, width: 0, height: 0};
    const fitted = width / height > aspect
        ? {width: height * aspect, height}
        : {width, height: width / aspect};
    return {x: (width - fitted.width) / 2, y: (height - fitted.height) / 2, ...fitted};
}

/**
 * @param {object} cr
 * @param {import('../core/previewSketches.js').SketchShape} shape
 * @param {{x: number, y: number, width: number, height: number}} box
 * @param {SketchPalette} palette
 */
function drawShape(cr, shape, box, palette) {
    const px = value => box.x + value * box.width;
    const py = value => box.y + value * box.height;
    const minSide = Math.min(box.width, box.height);
    const color = shape.tone === 'accent' ? palette.accent : palette.foreground;
    setSource(cr, color, TONE_ALPHA[shape.tone] ?? 1);

    switch (shape.kind) {
    case 'rect': {
        const width = shape.w * box.width;
        const height = shape.h * box.height;
        roundedRect(cr, px(shape.x), py(shape.y), width, height, Math.min(width, height) * shape.r);
        fillOrStroke(cr, shape.fill, minSide * (shape.stroke ?? STROKE_RATIO));
        break;
    }
    case 'circle':
        cr.newSubPath();
        cr.arc(px(shape.x), py(shape.y), shape.r * minSide, 0, 2 * Math.PI);
        fillOrStroke(cr, shape.fill, minSide * (shape.stroke ?? STROKE_RATIO));
        break;
    case 'arc':
        // Las vueltas se miden desde las 12; Cairo mide desde las 3.
        cr.newSubPath();
        cr.arc(px(shape.x), py(shape.y), shape.r * minSide,
            (shape.start - 0.25) * 2 * Math.PI, (shape.end - 0.25) * 2 * Math.PI);
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineWidth(minSide * STROKE_RATIO);
        cr.stroke();
        break;
    case 'line':
        cr.moveTo(px(shape.x), py(shape.y));
        cr.lineTo(px(shape.x2), py(shape.y2));
        cr.setLineCap(Cairo.LineCap.ROUND);
        cr.setLineWidth(Math.max(1, minSide * LINE_RATIO));
        cr.stroke();
        break;
    case 'text':
        drawText(cr, shape, px(shape.x), py(shape.y), shape.size * box.height);
        break;
    default:
        throw new RangeError(`Primitiva de boceto desconocida: ${shape.kind}`);
    }
}

/**
 * Texto con la linea base en `y`, alineado respecto a `x`.
 *
 * @param {object} cr
 * @param {import('../core/previewSketches.js').SketchShape} shape
 * @param {number} x
 * @param {number} y
 * @param {number} fontSize - En pixeles.
 */
function drawText(cr, shape, x, y, fontSize) {
    cr.selectFontFace('Sans', Cairo.FontSlant.NORMAL, shape.bold ? Cairo.FontWeight.BOLD : Cairo.FontWeight.NORMAL);
    cr.setFontSize(Math.max(1, fontSize));
    const {xAdvance} = cr.textExtents(shape.text);
    const offset = {left: 0, center: xAdvance / 2, right: xAdvance}[shape.align] ?? 0;
    cr.moveTo(x - offset, y);
    cr.showText(shape.text);
}

/**
 * @param {object} cr
 * @param {boolean} fill
 * @param {number} lineWidth - Grosor si solo se traza el contorno.
 */
function fillOrStroke(cr, fill, lineWidth) {
    if (fill) {
        cr.fill();
        return;
    }
    cr.setLineWidth(lineWidth);
    cr.stroke();
}

/**
 * @param {object} cr
 * @param {string} hex
 * @param {number} alpha
 */
function setSource(cr, hex, alpha) {
    const {red, green, blue} = hexToRgb(hex);
    cr.setSourceRGBA(red, green, blue, alpha);
}

/**
 * Traza (sin pintar) un rectangulo con esquinas redondeadas.
 *
 * @param {object} cr
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 */
function roundedRect(cr, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    cr.newSubPath();
    cr.arc(x + width - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + width - r, y + height - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + height - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, 1.5 * Math.PI);
    cr.closePath();
}
