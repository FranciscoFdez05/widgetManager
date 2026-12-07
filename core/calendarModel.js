/**
 * Calculo de la cuadricula de un mes para el widget de calendario. Modulo puro.
 */

/**
 * @typedef {object} DayCell
 * @property {number} day - Dia del mes (1..31).
 * @property {boolean} inMonth - False para los dias de relleno de meses vecinos.
 * @property {number} weekday - 0 = domingo ... 6 = sabado.
 */

/**
 * Orden de los dias de la semana empezando por `firstDay`.
 *
 * @param {number} firstDay - 0 = domingo, 1 = lunes...
 * @returns {Array<number>}
 */
export function weekdayOrder(firstDay) {
    return Array.from({length: 7}, (_, index) => (firstDay + index) % 7);
}

/**
 * Construye las semanas del mes, siempre completas de 7 dias.
 *
 * @param {number} year
 * @param {number} monthIndex - 0 = enero.
 * @param {number} firstDay - 0 = domingo, 1 = lunes...
 * @returns {Array<Array<DayCell>>}
 * @throws {RangeError} Si firstDay no esta entre 0 y 6.
 *
 * @example
 * buildMonthMatrix(2026, 11, 1); // diciembre de 2026, semanas de lunes a domingo
 */
export function buildMonthMatrix(year, monthIndex, firstDay) {
    if (!Number.isInteger(firstDay) || firstDay < 0 || firstDay > 6)
        throw new RangeError(`firstDay debe estar entre 0 y 6: ${firstDay}`);

    const first = new Date(year, monthIndex, 1);
    const leading = (first.getDay() - firstDay + 7) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;

    const weeks = [];
    for (let index = 0; index < totalCells; index++) {
        // Date normaliza los desbordes, asi los dias de relleno salen solos.
        const date = new Date(year, monthIndex, 1 - leading + index);
        if (index % 7 === 0)
            weeks.push([]);
        weeks[weeks.length - 1].push({
            day: date.getDate(),
            inMonth: date.getMonth() === ((monthIndex % 12) + 12) % 12,
            weekday: date.getDay(),
        });
    }
    return weeks;
}
