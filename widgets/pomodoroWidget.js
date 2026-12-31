/**
 * Widget pomodoro: temporizador de trabajo y descanso con notificacion al
 * terminar cada fase. Pulsar la tarjeta inicia o pausa.
 *
 * Modelos: completo (con botones), anillo (progreso de la fase alrededor
 * del tiempo), minimalista (solo el tiempo), barra (progreso de la fase en
 * horizontal) y sesiones (un punto por sesion del ciclo hasta el descanso
 * largo). Sin botones, se inicia y se pausa pulsando la tarjeta.
 *
 * El estado vive en memoria: si se recrea el widget (cambio de tema o de
 * tamano) se conserva gracias a `sharedState`, pero no sobrevive a cerrar
 * sesion, que es lo esperable de un temporizador.
 */

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {_, N_} from '../core/i18n.js';
import {
    createPomodoro,
    formatClock,
    PHASES,
    phaseProgress,
    remainingMs,
    resetPhase,
    tick,
    toggle,
} from '../core/pomodoro.js';
import {hexToRgba} from '../core/theme.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawRing} from '../shell/drawing.js';
import {BaseWidget} from './baseWidget.js';

const PHASE_LABELS = Object.freeze({
    [PHASES.WORK]: N_('CONCENTRACION'),
    [PHASES.SHORT_BREAK]: N_('DESCANSO'),
    [PHASES.LONG_BREAK]: N_('DESCANSO LARGO'),
});
const FINISHED_MESSAGES = Object.freeze({
    [PHASES.WORK]: N_('Sesion terminada. Toca descansar.'),
    [PHASES.SHORT_BREAK]: N_('Descanso terminado. A por la siguiente sesion.'),
    [PHASES.LONG_BREAK]: N_('Descanso largo terminado.'),
});

const RING_LINE_RATIO = 0.07;
const MINIMAL_FONT_RATIO = 0.32;
const BAR_FONT_RATIO = 0.26;
const DOT_ALPHA_OFF = 0.2;

/** Estado por id de widget, para sobrevivir a la recreacion del actor. */
const sharedState = new Map();

export class PomodoroWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        this._phase = new St.Label({style_class: 'wm-pomodoro-phase', style: `color: ${this.theme.accentColor};`,
            x_align: Clutter.ActorAlign.CENTER});
        this._clock = new St.Label({style_class: 'wm-pomodoro-clock', x_align: Clutter.ActorAlign.CENTER});
        if (this.variant === 'ring')
            return this._buildRing();
        if (this.variant === 'minimal')
            return this._buildMinimal();
        if (this.variant === 'bar')
            return this._buildBar();
        if (this.variant === 'sessions')
            return this._buildSessions();
        return this._buildFull();
    }

    /** @returns {St.BoxLayout} Fase, tiempo alineado a la izquierda y barra de progreso. */
    _buildBar() {
        const root = makeBox(true, {style_class: 'wm-pomodoro', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        const fontSize = Math.max(18, Math.round(this.size.height * BAR_FONT_RATIO));
        this._clock.style = `font-size: ${fontSize}px;`;
        this._clock.x_align = Clutter.ActorAlign.START;
        this._phase.x_align = Clutter.ActorAlign.START;
        const track = new St.Widget({style_class: 'wm-bar-track wm-pomodoro-track',
            layout_manager: new Clutter.BinLayout(), x_expand: true});
        // Escalado en X desde la izquierda: no depende del ancho real de la pista.
        this._barFill = new St.Widget({
            style_class: 'wm-bar-fill',
            style: `background-color: ${this.theme.accentColor};`,
            x_expand: true,
            y_expand: true,
            pivot_point: new Graphene.Point({x: 0, y: 0.5}),
            scale_x: 0,
        });
        track.add_child(this._barFill);
        [this._phase, this._clock, track].forEach(child => root.add_child(child));
        return root;
    }

    /** @returns {St.BoxLayout} Tiempo, fase y un punto por sesion del ciclo. */
    _buildSessions() {
        const root = makeBox(true, {style_class: 'wm-pomodoro', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        this._dots = [];
        const dots = makeBox(false, {style_class: 'wm-pomodoro-dots', x_align: Clutter.ActorAlign.CENTER});
        for (let index = 0; index < this._settingsForTimer().sessionsBeforeLongBreak; index++) {
            const dot = new St.Widget({style_class: 'wm-pomodoro-dot'});
            this._dots.push(dot);
            dots.add_child(dot);
        }
        [this._clock, this._phase, dots].forEach(child => root.add_child(child));
        return root;
    }

    /** @returns {St.Widget} Anillo con el tiempo y la fase superpuestos en el centro. */
    _buildRing() {
        const root = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_expand: true});
        this._progress = 0;
        this._ring = createDrawingArea((cr, width, height) => {
            const lineWidth = Math.max(3, Math.min(width, height) * RING_LINE_RATIO);
            drawRing(cr, {
                centerX: width / 2,
                centerY: height / 2,
                radius: Math.min(width, height) / 2 - lineWidth,
                lineWidth,
                fraction: this._progress,
                trackColor: this.theme.foregroundColor,
                fillColor: this.theme.accentColor,
            });
        });
        const center = makeBox(true, {x_align: Clutter.ActorAlign.CENTER, y_align: Clutter.ActorAlign.CENTER});
        center.add_child(this._clock);
        center.add_child(this._phase);
        root.add_child(this._ring);
        root.add_child(center);
        return root;
    }

    /** @returns {St.BoxLayout} */
    _buildMinimal() {
        const root = makeBox(true, {style_class: 'wm-pomodoro', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
        const fontSize = Math.max(18, Math.round(this.size.height * MINIMAL_FONT_RATIO));
        this._clock.style = `font-size: ${fontSize}px;`;
        root.add_child(this._clock);
        root.add_child(this._phase);
        return root;
    }

    /** @returns {St.BoxLayout} */
    _buildFull() {
        const root = makeBox(true, {style_class: 'wm-pomodoro', x_expand: true, y_expand: true,
            y_align: Clutter.ActorAlign.CENTER});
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
        // No se pausa con pantalla completa: tiene que avisar al terminar
        // la fase aunque haya un juego o un video delante.
        this.addInterval(1, () => {
            this._onTick();
            return true;
        }, {pausable: false});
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
            Main.notify('Pomodoro', _(FINISHED_MESSAGES[finished]));
        this._update(state);
    }

    /**
     * @param {import('../core/pomodoro.js').PomodoroState} state
     */
    _update(state) {
        this._state = state;
        sharedState.set(this.entry.id, {state, configKey: this._configKey});
        this._phase.text = _(PHASE_LABELS[state.phase]);
        this._clock.text = formatClock(remainingMs(state, Date.now()));
        if (this._sessions)
            this._sessions.text = _`${state.completedSessions} sesiones hoy`;
        if (this._toggleButton) {
            this._toggleButton.child.icon_name = state.running
                ? 'media-playback-pause-symbolic'
                : 'media-playback-start-symbolic';
        }
        if (this._ring) {
            this._progress = phaseProgress(state, this._settingsForTimer(), Date.now());
            this._ring.queue_repaint();
        }
        if (this._barFill)
            this._barFill.scale_x = phaseProgress(state, this._settingsForTimer(), Date.now());
        if (this._dots)
            this._updateDots(state.completedSessions);
    }

    /**
     * Enciende un punto por sesion terminada del ciclo en curso.
     *
     * @param {number} completedSessions - Total de sesiones terminadas.
     */
    _updateDots(completedSessions) {
        const cycle = this._dots.length;
        // Al completar el ciclo se enciende entero hasta empezar el siguiente.
        const done = completedSessions > 0 && completedSessions % cycle === 0 ? cycle : completedSessions % cycle;
        this._dots.forEach((dot, index) => {
            const alpha = index < done ? 1 : DOT_ALPHA_OFF;
            dot.style = `background-color: ${hexToRgba(index < done ? this.theme.accentColor : this.theme.foregroundColor, alpha)};`;
        });
    }
}
