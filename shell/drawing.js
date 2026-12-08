/**
 * Dibujo con Cairo para los modelos graficos de los widgets: esfera de
 * reloj, anillos de progreso, arco solar, reloj binario, graficas de
 * historial, medidores semicirculares y fase lunar. Los calculos (angulos,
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
 * Reloj binario: una columna de puntos por digito, alineadas abajo para que
 * los bits del mismo peso queden en la misma fila.
 *
 * @param {object} cr
 * @param {number} width
 * @param {number} height
 * @param {object} params
 * @param {Array<Array<boolean>>} params.columns - Ver `binaryClockColumns`.
 * @param {string} params.foreground - Color de los bits apagados, `#rrggbb`.
 * @param {string} params.accent - Color de los bits encendidos, `#rrggbb`.
 */
export function drawBinaryClock(cr, width, height, {columns, foreground, accent}) {
    const rows = Math.max(1, ...columns.map(column => column.length));
    // Hueco extra entre horas, minutos y segundos: cuenta como media columna.
    const slots = columns.length + (columns.length / 2 - 1) * 0.5;
    const cell = Math.min(width / slots, height / rows);
    const radius = cell * 0.36;
    if (radius <= 1)
        return;
    const offsetX = (width - cell * slots) / 2;
    const offsetY = (height - cell * rows) / 2;

    columns.forEach((bits, col) => {
        const centerX = offsetX + (col + Math.floor(col / 2) * 0.5 + 0.5) * cell;
        bits.forEach((isOn, bit) => {
            const row = rows - bits.length + bit;
            if (isOn)
                setColor(cr, accent);
            else
                setColor(cr, foreground, TRACK_ALPHA);
            cr.newSubPath();
            cr.arc(centerX, offsetY + (row + 0.5) * cell, radius, 0, 2 * Math.PI);
            cr.fill();
        });
    });
}

/**
 * Grafica de lineas de varias series 0..1 que comparten eje: la mas
 * reciente a la derecha. Cada serie usa un color.
 *
 * @param {object} cr
 * @param {number} width
 * @param {number} height
 * @param {object} params
 * @param {Array<{values: Array<number>, color: string}>} params.series
 * @param {number} params.capacity - Muestras que caben a lo ancho.
 * @param {string} params.gridColor - Color de las lineas guia, `#rrggbb`.
 */
export function drawLineChart(cr, width, height, {series, capacity, gridColor}) {
    const padding = 2;
    const chartHeight = height - padding * 2;
    if (chartHeight <= 4 || capacity < 2)
        return;
    const step = (width - padding * 2) / (capacity - 1);
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineJoin(Cairo.LineJoin.ROUND);

    setColor(cr, gridColor, TRACK_ALPHA);
    cr.setLineWidth(1);
    for (const fraction of [0, 0.5, 1]) {
        const y = padding + chartHeight * fraction;
        cr.moveTo(padding, y);
        cr.lineTo(width - padding, y);
        cr.stroke();
    }

    cr.setLineWidth(2);
    for (const {values, color} of series) {
        if (values.length < 2)
            continue;
        const startX = padding + (capacity - values.length) * step;
        setColor(cr, color);
        values.forEach((value, index) => {
            const x = startX + index * step;
            const y = padding + chartHeight * (1 - clampFraction(value));
            if (index === 0)
                cr.moveTo(x, y);
            else
                cr.lineTo(x, y);
        });
        cr.stroke();
    }
}

/**
 * Medidor semicircular: pista tenue de izquierda a derecha y arco relleno
 * segun la fraccion. Ocupa el ancho disponible con la base abajo.
 *
 * @param {object} cr
 * @param {number} width
 * @param {number} height
 * @param {object} params
 * @param {number} params.fraction - 0..1.
 * @param {number} params.lineRatio - Grosor relativo al radio.
 * @param {string} params.trackColor - `#rrggbb`.
 * @param {string} params.fillColor - `#rrggbb`.
 */
export function drawGauge(cr, width, height, {fraction, lineRatio, trackColor, fillColor}) {
    const outer = Math.min(width / 2, height) - 2;
    const lineWidth = Math.max(3, outer * lineRatio);
    const radius = outer - lineWidth / 2;
    if (radius <= 4)
        return;
    const centerX = width / 2;
    const baseY = (height + outer) / 2;
    cr.setLineCap(Cairo.LineCap.ROUND);
    cr.setLineWidth(lineWidth);

    setColor(cr, trackColor, TRACK_ALPHA);
    cr.newSubPath();
    cr.arc(centerX, baseY, radius, Math.PI, 2 * Math.PI);
    cr.stroke();

    const value = clampFraction(fraction);
    if (value <= 0)
        return;
    setColor(cr, fillColor);
    cr.newSubPath();
    cr.arc(centerX, baseY, radius, Math.PI, Math.PI + value * Math.PI);
    cr.stroke();
}

/**
 * Luna con la parte iluminada segun su edad. La sombra se dibuja con dos
 * semicirculos: el borde exterior y el terminador, una elipse cuyo ancho
 * depende de la fase.
 *
 * @param {object} cr
 * @param {number} width
 * @param {number} height
 * @param {object} params
 * @param {number} params.cycleFraction - 0 = luna nueva, 0.5 = llena, 1 = nueva.
 * @param {string} params.lightColor - `#rrggbb`.
 * @param {string} params.shadowColor - `#rrggbb`.
 */
export function drawMoon(cr, width, height, {cycleFraction, lightColor, shadowColor}) {
    const radius = Math.min(width, height) / 2 - 2;
    if (radius <= 4)
        return;
    const centerX = width / 2;
    const centerY = height / 2;
    const phase = clampFraction(cycleFraction);

    setColor(cr, shadowColor, TRACK_ALPHA * 2);
    cr.newSubPath();
    cr.arc(centerX, centerY, radius, 0, 2 * Math.PI);
    cr.fill();

    // En creciente la luz esta a la derecha; en menguante, a la izquierda.
    const isWaxing = phase <= 0.5;
    // Ancho del terminador: -1 (luna nueva) .. 1 (llena) relativo al radio.
    const terminator = -Math.cos(phase * 2 * Math.PI);
    setColor(cr, lightColor);
    cr.save();
    cr.translate(centerX, centerY);
    cr.newSubPath();
    // Borde exterior iluminado: semicirculo derecho o izquierdo.
    if (isWaxing)
        cr.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
    else
        cr.arc(0, 0, radius, Math.PI / 2, 3 * Math.PI / 2);
    // Terminador: media elipse de vuelta al punto de partida (abajo si es
    // creciente, arriba si es menguante). Pasa por la derecha en el creciente
    // fino y en la gibosa menguante; por la izquierda en los otros dos casos.
    cr.save();
    cr.scale(Math.max(Math.abs(terminator), 0.001), 1);
    const viaRight = isWaxing === (terminator < 0);
    const from = isWaxing ? Math.PI / 2 : -Math.PI / 2;
    if (isWaxing === viaRight)
        cr.arcNegative(0, 0, radius, from, from - Math.PI);
    else
        cr.arc(0, 0, radius, from, from + Math.PI);
    cr.restore();
    cr.closePath();
    cr.fill();
    cr.restore();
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
