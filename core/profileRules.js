/**
 * Reglas que cambian de perfil solas, por horario o por numero de monitores.
 * Se guardan como JSON en la clave `profile-rules`. Modulo puro.
 */

const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/**
 * @typedef {{kind: 'time', profile: string, from: string, to: string}
 *   | {kind: 'monitors', profile: string, count: number}} ProfileRule
 */

/**
 * @param {string} value - `HH:MM`.
 * @returns {number | null} Minutos desde medianoche.
 */
export function parseTime(value) {
    const match = TIME_PATTERN.exec(String(value ?? '').trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * @param {unknown} rule
 * @returns {boolean}
 */
function isValidRule(rule) {
    if (!rule || typeof rule !== 'object' || typeof rule.profile !== 'string' || rule.profile === '')
        return false;
    if (rule.kind === 'time')
        return parseTime(rule.from) !== null && parseTime(rule.to) !== null;
    return rule.kind === 'monitors' && Number.isInteger(rule.count) && rule.count > 0;
}

/**
 * @param {string} json
 * @returns {Array<ProfileRule>} Las reglas no validas se descartan.
 */
export function parseRules(json) {
    try {
        const raw = JSON.parse(json || '[]');
        return Array.isArray(raw) ? raw.filter(isValidRule) : [];
    } catch {
        return [];
    }
}

/**
 * Primera regla que se cumple. Un horario con `from` mayor que `to` cruza la
 * medianoche; el final no se incluye, asi dos tramos seguidos no compiten.
 *
 * @param {Array<ProfileRule>} rules
 * @param {{minutes: number, monitors: number}} state
 * @returns {ProfileRule | null}
 */
export function matchRule(rules, {minutes, monitors}) {
    return rules.find(rule => {
        if (rule.kind === 'monitors')
            return rule.count === monitors;
        const from = parseTime(rule.from);
        const to = parseTime(rule.to);
        return from <= to ? minutes >= from && minutes < to : minutes >= from || minutes < to;
    }) ?? null;
}

/**
 * @param {ProfileRule | null} rule
 * @returns {string} Identifica la regla aplicada; vacio si no hay ninguna.
 */
export function ruleKey(rule) {
    return rule ? JSON.stringify([rule.kind, rule.profile, rule.from ?? rule.count, rule.to ?? '']) : '';
}
