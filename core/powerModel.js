/**
 * Baterias que informa UPower (portatil, raton, auriculares...). Modulo puro.
 */

/** Tipos de org.freedesktop.UPower.Device con su icono y su nombre. */
const DEVICE_KINDS = Object.freeze({
    2: ['battery-good-symbolic', 'Bateria'],
    3: ['uninterruptible-power-supply-symbolic', 'SAI'],
    5: ['input-mouse-symbolic', 'Raton'],
    6: ['input-keyboard-symbolic', 'Teclado'],
    8: ['phone-symbolic', 'Telefono'],
    9: ['multimedia-player-symbolic', 'Reproductor'],
    10: ['input-tablet-symbolic', 'Tableta'],
    12: ['input-gaming-symbolic', 'Mando'],
    13: ['input-tablet-symbolic', 'Lapiz'],
    17: ['audio-headset-symbolic', 'Auriculares con microfono'],
    18: ['audio-speakers-symbolic', 'Altavoces'],
    19: ['audio-headphones-symbolic', 'Auriculares'],
});
const LINE_POWER = 1;
const CHARGING_STATES = new Set([1, 4]);

/**
 * @typedef {object} PowerDevice
 * @property {string} name
 * @property {string} kind - Nombre generico, sin traducir.
 * @property {string} icon
 * @property {number} percent - 0..100.
 * @property {boolean} charging - Cargando o ya llena.
 */

/**
 * @param {Record<string, unknown>} properties - Propiedades de un dispositivo de UPower.
 * @returns {PowerDevice | null} Null si no es una bateria presente.
 */
export function parsePowerDevice(properties) {
    const {Type: type, IsPresent: present, Percentage: percentage, State: state, Model: model} = properties;
    if (type === LINE_POWER || type === undefined || present === false || !Number.isFinite(percentage))
        return null;
    const [icon, kind] = DEVICE_KINDS[type] ?? ['battery-good-symbolic', 'Dispositivo'];
    // El modelo de la bateria del portatil es una referencia de fabrica que
    // no dice nada; en los perifericos si es su nombre.
    const name = type === 2 ? '' : String(model ?? '').trim();
    return {
        name,
        kind,
        icon,
        percent: Math.round(Math.min(Math.max(percentage, 0), 100)),
        charging: CHARGING_STATES.has(state),
    };
}
