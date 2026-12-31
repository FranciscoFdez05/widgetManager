/**
 * Lista de tareas guardada como texto, una por linea, con `[x]` delante de
 * las hechas. Es el formato que ve el usuario en el editor. Modulo puro.
 */

const DONE_PATTERN = /^\[[xX]\]\s*/;
const PENDING_PATTERN = /^\[\s?\]\s*/;

/**
 * @typedef {object} Task
 * @property {string} text
 * @property {boolean} done
 */

/**
 * @param {string} source
 * @returns {Array<Task>} Sin lineas vacias.
 */
export function parseTasks(source) {
    return String(source ?? '').split('\n')
        .map(line => line.trim())
        .map(line => ({done: DONE_PATTERN.test(line), text: line.replace(DONE_PATTERN, '').replace(PENDING_PATTERN, '')}))
        .filter(task => task.text !== '');
}

/**
 * @param {Array<Task>} tasks
 * @returns {string}
 */
export function serializeTasks(tasks) {
    return tasks.map(({text, done}) => (done ? `[x] ${text}` : text)).join('\n');
}

/**
 * @param {string} source
 * @param {number} index - Posicion en `parseTasks(source)`.
 * @returns {string} Texto con esa tarea marcada o desmarcada.
 */
export function toggleTask(source, index) {
    return serializeTasks(parseTasks(source)
        .map((task, position) => (position === index ? {...task, done: !task.done} : task)));
}

/**
 * @param {Array<Task>} tasks
 * @returns {{done: number, total: number, fraction: number}}
 */
export function taskProgress(tasks) {
    const done = tasks.filter(task => task.done).length;
    return {done, total: tasks.length, fraction: tasks.length > 0 ? done / tasks.length : 0};
}
