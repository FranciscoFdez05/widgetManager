/**
 * Lectura minima de feeds RSS 2.0 y Atom. Modulo puro.
 *
 * GJS no incluye un parser XML y anadir uno seria una dependencia nueva; los
 * feeds solo necesitan titulo, enlace y fecha de cada entrada, que se
 * extraen de forma tolerante con expresiones regulares acotadas.
 */

import {_} from './i18n.js';

const NAMED_ENTITIES = Object.freeze({amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' '});
const SAFE_LINK = /^https?:\/\//i;

/**
 * @typedef {object} FeedItem
 * @property {string} title
 * @property {string} link - Solo http(s); vacio si no hay enlace seguro.
 * @property {number | null} timestamp - Milisegundos o null si no hay fecha.
 * @property {string} source - Titulo del feed.
 */

/**
 * @param {string} text
 * @returns {string}
 */
export function decodeEntities(text) {
    return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (match, entity) => {
        if (entity[0] === '#') {
            const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
        }
        return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
    });
}

/**
 * Texto plano de un fragmento: quita CDATA, etiquetas y entidades.
 *
 * @param {string} fragment
 * @returns {string}
 */
function toPlainText(fragment) {
    const withoutCdata = fragment.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
    return decodeEntities(withoutCdata.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
}

/**
 * @param {string} block
 * @param {string} tag
 * @returns {string | null} Contenido del primer elemento `tag` o null.
 */
function firstElement(block, tag) {
    const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(block);
    return match ? match[1] : null;
}

/**
 * @param {string} block - Una entrada Atom o RSS.
 * @returns {string}
 */
function extractLink(block) {
    const atomLinks = [...block.matchAll(/<link\b([^>]*)\/?>/gi)].map(match => match[1]);
    for (const attributes of atomLinks) {
        const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1];
        const rel = /\brel\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1] ?? 'alternate';
        if (href && rel === 'alternate')
            return sanitizeLink(decodeEntities(href));
    }
    const rssLink = firstElement(block, 'link');
    return rssLink ? sanitizeLink(toPlainText(rssLink)) : '';
}

/**
 * @param {string} link
 * @returns {string} El enlace si es http(s); si no, cadena vacia.
 */
function sanitizeLink(link) {
    return SAFE_LINK.test(link.trim()) ? link.trim() : '';
}

/**
 * @param {string} block
 * @returns {number | null}
 */
function extractTimestamp(block) {
    for (const tag of ['pubDate', 'published', 'updated', 'dc:date']) {
        const raw = firstElement(block, tag);
        const timestamp = raw ? Date.parse(toPlainText(raw)) : NaN;
        if (Number.isFinite(timestamp))
            return timestamp;
    }
    return null;
}

/**
 * @param {string} xml - Documento RSS o Atom.
 * @returns {{title: string, items: Array<FeedItem>}}
 * @throws {Error} Si no parece un feed.
 */
export function parseFeed(xml) {
    const isAtom = /<feed[\s>]/i.test(xml);
    const isRss = /<(rss|rdf:RDF|channel)[\s>]/i.test(xml);
    if (!isAtom && !isRss)
        throw new Error('El contenido no es un feed RSS ni Atom');

    const blocks = xml.match(isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) ?? [];
    const header = xml.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i)[0];
    const title = toPlainText(firstElement(header, 'title') ?? '');

    const items = blocks.map(block => ({
        title: toPlainText(firstElement(block, 'title') ?? '') || _('(sin titulo)'),
        link: extractLink(block),
        timestamp: extractTimestamp(block),
        source: title,
    }));
    return {title, items};
}

/**
 * Une varios feeds, ordena por fecha (las entradas sin fecha al final) y
 * elimina enlaces duplicados.
 *
 * @param {Array<Array<FeedItem>>} lists
 * @param {number} limit
 * @returns {Array<FeedItem>}
 */
export function mergeFeedItems(lists, limit) {
    const seen = new Set();
    return lists.flat()
        .sort((a, b) => (b.timestamp ?? -Infinity) - (a.timestamp ?? -Infinity))
        .filter(item => {
            const key = item.link || `${item.source}|${item.title}`;
            if (seen.has(key))
                return false;
            seen.add(key);
            return true;
        })
        .slice(0, limit);
}

/**
 * @param {string} value - URLs separadas por comas, espacios o saltos de linea.
 * @returns {Array<string>} Solo las http(s), sin duplicados.
 */
export function parseFeedList(value) {
    return [...new Set((value ?? '').split(/[\s,]+/).filter(url => SAFE_LINK.test(url)))];
}

/**
 * @param {number} timestamp
 * @param {number} now
 * @returns {string} Por ejemplo `19m`, `3h`, `2d`.
 */
export function formatAge(timestamp, now) {
    const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
    if (minutes < 60)
        return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}
