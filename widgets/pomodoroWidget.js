/**
 * Widget pomodoro: temporizador de trabajo y descanso con notificacion al
 * terminar cada fase. Pulsar la tarjeta inicia o pausa.
 *
 * El estado vive en memoria: si se recrea el widget (cambio de tema o de
 * tamano) se conserva gracias a `sharedState`, pero no sobrevive a cerrar
 * sesion, que es lo esperable de un temporizador.
 */

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {createPomodoro, formatClock, PHASES, remainingMs, resetPhase, tick, toggle} from '../core/pomodoro.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

const PHASE_LABELS = Object.freeze({
    [PHASES.WORK]: 'CONCENTRACION',
    [PHASES.SHORT_BREAK]: 'DESCANSO',
    [PHASES.LONG_BREAK]: 'DESCANSO LARGO',
});
const FINISHED_MESSAGES = Object.freeze({
    [PHASES.WORK]: 'Sesion terminada. Toca descansar.',
    [PHASES.SHORT_BREAK]: 'Descanso terminado. A por la siguiente sesion.',
    [PHASES.LONG_BREAK]: 'Descanso largo terminado.',
});

/** Estado por id de widget, para sobrevivir a la recreacion del actor. */
const sharedState = new Map();

export class PomodoroWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const root = makeBox(true, {style_class: 'wm-pomodoro', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        this._phase = new St.Label({style_class: 'wm-pomodoro-phase', style: `color: ${this.theme.accentColor};`,
            x_align: Clutter.ActorAlign.CENTER});
        this._clock = new St.Label({style_class: 'wm-pomodoro-clock', x_align: Clutter.ActorAlign.CENTER});
        this._sessions = new St.Label({style_class: 'wm-pomodoro-sessions', x_align: Clutter.ActorAlign.CENTER});

        const controls = makeBox(false, {x_align: Clutter.ActorAlign.CENTER, style_class: 'wm-pomodoro-controls'});
        this._toggleButton = new St.Button({
            style_class: 'wm-icon-button',
            child: new St.Icon({icon_name: 'media-playback-start-symbolic', icon_size: 20}),
            accessible_name: 'Iniciar o pausar',
        });
        this._toggleButton.connect('clicked', () => this.activate());
        const resetButton = new St.Button({
            style_class: 'wm-icon-button',
            child: new St.Icon({icon_name: 'view-refresh-symbolic', icon_size: 18}),
            accessible_name: 'Reiniciar fase',
        });
        resetButton.connect('clicked', () => this._update(resetPhase(this._state, this._settingsForTimer())));
        controls.add_child(this._toggleButton);
        controls.add_child(resetButton);

        [this._phase, this._clock, this._sessions, controls].forEach(child => root.add_child(child));
        return root;
    }

    /** @returns {import('../core/pomodoro.js').PomodoroSettings} */
    _settingsForTimer() {
        return {
            workMinutes: Number(this.config.workMinutes) || 25,
            shortBreakMinutes: Number(this.config.shortBreakMinutes) || 5,
            longBreakMinutes: Number(this.config.longBreakMinutes) || 15,
            sessionsBeforeLongBreak: Math.max(1, Number(this.config.sessionsBeforeLongBreak) || 4),
        };
    }

    start() {
        const saved = sharedState.get(this.entry.id);
        const configKey = JSON.stringify(this._settingsForTimer());
        // Si han cambiado las duraciones, se empieza de cero con las nuevas.
        this._state = saved?.configKey === configKey ? saved.state : createPomodoro(this._settingsForTimer());
        this._configKey = configKey;
        this._update(this._state);
        this.addInterval(1, () => {
            this._onTick();
            return true;
        });
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    activate() {
        this._update(toggle(this._state, Date.now()));
    }

    _onTick() {
        const {state, finished} = tick(this._state, this._settingsForTimer(), Date.now());
        if (finished)
            Main.notify('Pomodoro', FINISHED_MESSAGES[finished]);
        this._update(state);
    }

    /**
     * @param {import('../core/pomodoro.js').PomodoroState} state
     */
    _update(state) {
        this._state = state;
        sharedState.set(this.entry.id, {state, configKey: this._configKey});
        this._phase.text = PHASE_LABELS[state.phase];
        this._clock.text = formatClock(remainingMs(state, Date.now()));
        this._sessions.text = `${state.completedSessions} sesiones hoy`;
        this._toggleButton.child.icon_name = state.running ? 'media-playback-pause-symbolic' : 'media-playback-start-symbolic';
    }
}
