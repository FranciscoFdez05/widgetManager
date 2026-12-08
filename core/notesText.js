/**
 * Formato del texto de las notas para el modelo "Con titular". Modulo puro.
 */

/**
 * Separa la primera linea con texto (el titular) del resto (el cuerpo).
 *
 * @param {string} text
 * @returns {{title: string, body: string}} Cadenas vacias si no hay texto.
 *
 * @example
 * splitTitle('\nCompra\nleche\npan'); // => {title: 'Compra', body: 'leche\npan'}
 */
export function splitTitle(text) {
    const lines = (text ?? '').split('\n');
    const titleIndex = lines.findIndex(line => line.trim());
    if (titleIndex < 0)
        return {title: '', body: ''};
    return {
        title: lines[titleIndex].trim(),
        body: lines.slice(titleIndex + 1).join('\n').trim(),
    };
}
