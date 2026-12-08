/**
 * Dibujo con Cairo para los modelos graficos de los widgets: esfera de
 * reloj, anillos de progreso y arco solar. Los calculos (angulos,
 * fracciones) estan en `core/widgetGraphics.js`.
 */

import Cairo from 'cairo';
import St from 'gi://St';

import {hexToRgb} from '../core/theme.js';
import {clampFraction} from '../core/widgetGraphics.js';

const START_ANGLE = -Math.PI / 2; // Las 12 en punto: Cairo mide desde las 3.
const TRACK_ALPHA = 0.15;

/**
 * Crea un St.DrawingArea que se redibuja con `draw`. Se expande para ocupar
 * el hueco que le deje su contenedor, porque no tiene tamano natural.
 *
 * @param {(cr: object, width: number, height: number) => void} draw
 * @param {object} [params] - Propiedades adicionales de St.DrawingArea.
 * @returns {St.DrawingArea}
 */
export function createDrawingArea(draw, params = {}) {
    const area = new St.DrawingArea({x_expand: true, y_expand: true, ...params});
    area.connect('repaint', () => {
        const cr = area.get_context();
        const [width, height] = area.get_surface_size();
        try {
            if (width > 0 && height > 0)
                draw(cr, width, height);
        } finally {
            // Sin $dispose el contexto se libera tarde y la shell avisa de
            // fugas en el journal.
            cr.$dispose();
        }
    });
    return area;
}

/**
 * @param {object} cr - Contexto de Cairo.
 * @param {string} hex - Color `#rrggbb`.
 * @param {number} [alpha]
 */
export function setColor(cr, hex, alpha = 1) {
    const {red, green, blue} = hexToRgb(hex);
    cr.setSourceRGBA(red, green, blue, alpha);
}

/**
 * Anillo de progreso: pista tenue completa y arco relleno desde las 12.
 *
 * @param {object} cr
 * @param {object} params
 * @param {number} params.centerX
 * @param {number} params.centerY
 * @param {number} params.radius
 * @param {number} params.lineWidth
 * @param {number} params.fraction - 0..1.
 * @param {string} params.trackColor - `#rrggbb`.
 * @param {string} params.fillColor - `#rrggbb`.
 */
export function drawRing(cr, {centerX, centerY, radius, lineWidth, fraction, trackColor, fillColor}) {
    cr.setLineWidth(lineWidth);
    cr.setLineCap(Cairo.LineCap.ROUND);

    setColor(cr, trackColor, TRACK_ALPHA);
    cr.newSubPath();
    cr.arc(centerX, centerY, radius, 0, 2 * Math.PI);
    cr.stroke();

    const value = clampFraction(fraction);
    if (value <= 0)
        return;
    setColor(cr, fillColor);
    cr.newSubPath();
    cr.arc(centerX, centerY, radius, START_ANGLE, START_ANGLE + value * 2 * Math.PI);
    cr.stroke();
}

/**
 * Esfera de reloj analogico centrada en el area.
 *
 * @param {object} cr
 * @param {number} width
 * @param {number} height
 * @param {object} params
 * @param {{hour: number, minute: number, second: number}} params.angles - Ver `clockHandAngles`.
 * @param {string} params.foreground - Color de esfera y agujas, `#rrggbb`.
 * @param {string} params.accent - Color del segundero, `#rrggbb`.
 * @param {boolean} params.showSeconds
 */
export function drawClockFace(cr, width, height, {angles, foreground, accent, showSeconds}) {
    const radius = Math.min(width, height) / 2 - 2;
    if (radius <= 4)
        return;
    const centerX = width / 2;
    const centerY = height / 2;
    cr.setLineCap(Cairo.LineCap.ROUND);

    // Marcas de las horas; las de 12, 3, 6 y 9 mas largas.
    for (let hour = 0; hour < 12; hour++) {
        const isQuarter = hour % 3 === 0;
        const angle = (hour / 12) * 2 * Math.PI;
        setColor(cr, foreground, isQuarter ? 0.9 : 0.45);
        cr.setLineWidth(Math.max(1, radius * (isQuarter ? 0.05 : 0.03)));
        strokeRadial(cr, centerX, centerY, angle, radius * (isQuarter ? 0.8 : 0.86), radius * 0.95);
    }

    setColor(cr, foreground);
    cr.setLineWidth(Math.max(2, radius * 0.08));
    strokeRadial(cr, centerX, centerY, angles.hour, 0, radius * 0.5);
    cr.setLineWidth(Math.max(1.5, radius * 0.05));
    strokeRadial(cr, centerX, centerY, angles.minute, 0, radius * 0.75);

    setColor(cr, accent);
    if (showSeconds) {
        cr.setLineWidth(Math.max(1, radius * 0.02));
        strokeRadial(cr, centerX, centerY, angles.second, -radius * 0.12, radius * 0.85);
    }
    cr.newSubPath();
    cr.arc(centerX, centerY, Math.max(2, radius * 0.06), 0, 2 * Math.PI);
    cr.fill();
}

/**
 * Arco solar: semicirculo del horizonte de salida al de puesta, con el sol
 * en la posicion del dia transcurrido. Con `progress` null (noche o dia
 * polar) solo se dibuja el arco.
 *
 * @param {object} cr
 * @param {number} width
 * @param {number} height
 * @param {object} params
 * @param {number | null} params.progress - 0..1, ver `dayProgress`.
 * @param {string} params.foreground - `#rrggbb`.
 * @param {string} params.accent - `#rrggbb`.
 */
export function drawSunArc(cr, width, height, {progress, foreground, accent}) {
    const radius = Math.min(width / 2, height) - 8;
    if (radius <= 4)
        return;
    const centerX = width / 2;
    const baseY = height - 4;
    cr.setLineCap(Cairo.LineCap.ROUND);

    setColor(cr, foreground, 0.35);
    cr.setLineWidth(1);
    cr.moveTo(centerX - radius - 6, baseY);
    cr.lineTo(centerX + radius + 6, baseY);
    cr.stroke();

    cr.setLineWidth(3);
    setColor(cr, foreground, TRACK_ALPHA * 2);
    cr.newSubPath();
    cr.arc(centerX, baseY, radius, Math.PI, 2 * Math.PI);
    cr.stroke();
    if (progress === null)
        return;

    const angle = Math.PI + clampFraction(progress) * Math.PI;
    setColor(cr, accent);
    cr.newSubPath();
    cr.arc(centerX, baseY, radius, Math.PI, angle);
    cr.stroke();
    cr.newSubPath();
    cr.arc(centerX + radius * Math.cos(angle), baseY + radius * Math.sin(angle), 6, 0, 2 * Math.PI);
    cr.fill();
}

/**
 * Traza un segmento radial entre dos distancias al centro.
 *
 * @param {object} cr
 * @param {number} centerX
 * @param {number} centerY
 * @param {number} angle - Radianes desde las 12 en sentido horario.
 * @param {number} from - Distancia inicial (negativa = al otro lado del centro).
 * @param {number} to - Distancia final.
 */
function strokeRadial(cr, centerX, centerY, angle, from, to) {
    const dx = Math.sin(angle);
    const dy = -Math.cos(angle);
    cr.moveTo(centerX + dx * from, centerY + dy * from);
    cr.lineTo(centerX + dx * to, centerY + dy * to);
    cr.stroke();
}
