/**
 * Maquina de estados del temporizador pomodoro. Modulo puro e inmutable:
 * cada operacion devuelve un estado nuevo y el reloj se pasa como argumento.
 */

export const PHASES = Object.freeze({WORK: 'work', SHORT_BREAK: 'shortBreak', LONG_BREAK: 'longBreak'});

/**
 * @typedef {object} PomodoroSettings
 * @property {number} workMinutes
 * @property {number} shortBreakMinutes
 * @property {number} longBreakMinutes
 * @property {number} sessionsBeforeLongBreak
 */

/**
 * @typedef {object} PomodoroState
 * @property {string} phase
 * @property {boolean} running
 * @property {number} remainingMs - Valido cuando no esta en marcha.
 * @property {number | null} endsAt - Marca de tiempo de fin cuando esta en marcha.
 * @property {number} completedSessions
 */

/**
 * @param {PomodoroSettings} settings
 * @param {string} phase
 * @returns {number}
 */
export function phaseDurationMs(settings, phase) {
    const minutes = {
        [PHASES.WORK]: settings.workMinutes,
        [PHASES.SHORT_BREAK]: settings.shortBreakMinutes,
        [PHASES.LONG_BREAK]: settings.longBreakMinutes,
    }[phase];
    if (!(minutes > 0))
        throw new RangeError(`Duracion no valida para ${phase}: ${minutes}`);
    return minutes * 60000;
}

/**
 * @param {PomodoroSettings} settings
 * @returns {PomodoroState}
 */
export function createPomodoro(settings) {
    return {
        phase: PHASES.WORK,
        running: false,
        remainingMs: phaseDurationMs(settings, PHASES.WORK),
        endsAt: null,
        completedSessions: 0,
    };
}

/**
 * @param {PomodoroState} state
 * @param {number} now
 * @returns {number}
 */
export function remainingMs(state, now) {
    return state.running ? Math.max(0, state.endsAt - now) : state.remainingMs;
}

/**
 * @param {PomodoroState} state
 * @param {number} now
 * @returns {PomodoroState}
 */
export function toggle(state, now) {
    if (state.running)
        return {...state, running: false, remainingMs: remainingMs(state, now), endsAt: null};
    return {...state, running: true, endsAt: now + state.remainingMs};
}

/**
 * Vuelve al principio de la fase actual, parado.
 *
 * @param {PomodoroState} state
 * @param {PomodoroSettings} settings
 * @returns {PomodoroState}
 */
export function resetPhase(state, settings) {
    return {...state, running: false, endsAt: null, remainingMs: phaseDurationMs(settings, state.phase)};
}

/**
 * Avanza el temporizador. Si la fase ha terminado pasa a la siguiente,
 * parada, para que el usuario decida cuando empezarla.
 *
 * @param {PomodoroState} state
 * @param {PomodoroSettings} settings
 * @param {number} now
 * @returns {{state: PomodoroState, finished: string | null}} `finished` es la fase que acaba de terminar.
 */
export function tick(state, settings, now) {
    if (!state.running || now < state.endsAt)
        return {state, finished: null};

    const completedSessions = state.phase === PHASES.WORK ? state.completedSessions + 1 : state.completedSessions;
    let nextPhase = PHASES.WORK;
    if (state.phase === PHASES.WORK) {
        nextPhase = completedSessions % settings.sessionsBeforeLongBreak === 0
            ? PHASES.LONG_BREAK
            : PHASES.SHORT_BREAK;
    }
    return {
        state: {
            phase: nextPhase,
            running: false,
            endsAt: null,
            remainingMs: phaseDurationMs(settings, nextPhase),
            completedSessions,
        },
        finished: state.phase,
    };
}

/**
 * @param {number} milliseconds
 * @returns {string} `mm:ss`.
 */
export function formatClock(milliseconds) {
    const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
    return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

/**
 * Fraccion completada de la fase actual, para dibujar el progreso.
 *
 * @param {PomodoroState} state
 * @param {PomodoroSettings} settings
 * @param {number} now
 * @returns {number} 0..1.
 */
export function phaseProgress(state, settings, now) {
    const total = phaseDurationMs(settings, state.phase);
    return Math.min(Math.max(1 - remainingMs(state, now) / total, 0), 1);
}
