/**
 * Contribuciones publicas de GitHub. Modulo puro.
 *
 * La API oficial (GraphQL) exige un token; para no pedir credenciales se lee
 * el fragmento HTML publico del calendario de contribuciones. Es un formato
 * no documentado: si GitHub lo cambia, `parseContributions` lanza un error
 * explicito en lugar de mostrar datos falsos.
 */

const USERNAME = /^[a-z\d](?:[a-z\d-]{0,38})$/i;

/**
 * @param {string} username
 * @returns {string}
 * @throws {RangeError} Si el usuario no tiene un formato valido de GitHub.
 */
export function buildContributionsUrl(username) {
    const name = (username ?? '').trim();
    if (!USERNAME.test(name))
        throw new RangeError('Usuario de GitHub no valido');
    return `https://github.com/users/${encodeURIComponent(name)}/contributions`;
}

/**
 * @typedef {object} ContributionDay
 * @property {string} date - `YYYY-MM-DD`.
 * @property {number} level - Intensidad 0..4 tal como la pinta GitHub.
 */

/**
 * @param {string} html
 * @returns {{total: number | null, days: Array<ContributionDay>}}
 * @throws {Error} Si no se encuentra ningun dia.
 */
export function parseContributions(html) {
    const days = [];
    for (const match of html.matchAll(/<td\b[^>]*>/gi)) {
        const tag = match[0];
        const date = /\bdata-date="(\d{4}-\d{2}-\d{2})"/.exec(tag)?.[1];
        const level = /\bdata-level="([0-4])"/.exec(tag)?.[1];
        if (date && level !== undefined)
            days.push({date, level: Number(level)});
    }
    if (days.length === 0)
        throw new Error('No se reconoce el calendario de contribuciones de GitHub');

    days.sort((a, b) => a.date.localeCompare(b.date));
    const totalMatch = /([\d.,]+)\s+contributions?\s+in\s+the\s+last\s+year/i.exec(html);
    const total = totalMatch ? Number(totalMatch[1].replace(/[.,]/g, '')) : null;
    return {total, days};
}

/**
 * Rachas de dias con actividad. La racha actual cuenta hasta hoy, o hasta
 * ayer si hoy aun no hay contribuciones (como hace GitHub).
 *
 * @param {Array<ContributionDay>} days - Ordenados por fecha.
 * @param {string} today - `YYYY-MM-DD`.
 * @returns {{current: number, longest: number}}
 */
export function computeStreaks(days, today) {
    let longest = 0;
    let running = 0;
    for (const day of days) {
        if (day.date > today)
            break;
        running = day.level > 0 ? running + 1 : 0;
        longest = Math.max(longest, running);
    }

    const past = days.filter(day => day.date <= today);
    let index = past.length - 1;
    if (index >= 0 && past[index].date === today && past[index].level === 0)
        index--;
    let current = 0;
    while (index >= 0 && past[index].level > 0) {
        current++;
        index--;
    }
    return {current, longest};
}

/**
 * Agrupa los ultimos dias en semanas (columnas) de 7 dias para dibujarlos.
 *
 * @param {Array<ContributionDay>} days - Ordenados por fecha.
 * @param {number} weeks
 * @returns {Array<Array<ContributionDay>>}
 */
export function lastWeeks(days, weeks) {
    const recent = days.slice(-weeks * 7);
    const columns = [];
    for (let index = 0; index < recent.length; index += 7)
        columns.push(recent.slice(index, index + 7));
    return columns;
}
