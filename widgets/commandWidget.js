/**
 * Widget que muestra la salida de un comando del usuario cada cierto tiempo.
 * Modelos: texto, terminal, cifra grande, centrado y destacada.
 *
 * Solo ejecuta con `enabled`, que esta apagado por defecto y se apaga al
 * importar: una disposicion ajena no puede lanzar nada por si sola.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {buildCommandArgv, cleanOutput} from '../core/commandOutput.js';
import {_} from '../core/i18n.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_async');

const MIN_INTERVAL_SECONDS = 2;
const MAX_LINES = 60;
const FIGURE_RATIO = 0.36;
const decoder = new TextDecoder();

export class CommandWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const isHighlight = this.variant === 'highlight';
        const isFigure = this.variant === 'figure';
        const isCentered = isFigure || this.variant === 'centered';
        const align = isCentered ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL;
        const root = makeBox(true, {
            style_class: isHighlight ? 'wm-accent-panel' : '',
            style: isHighlight ? `background-color: ${this.theme.accentColor};` : '',
            x_expand: true,
            y_expand: true,
        });
        if (this.config.title) {
            root.add_child(new St.Label({
                text: this.config.title,
                style_class: 'wm-heading',
                style: isHighlight ? '' : `color: ${this.theme.accentColor};`,
                x_align: align,
            }));
        }
        const fontSize = Math.max(18, Math.round(this.size.height * FIGURE_RATIO));
        this._output = new St.Label({
            style_class: {figure: 'wm-figure', terminal: 'wm-command-terminal'}[this.variant] ?? 'wm-body',
            style: isFigure ? `font-size: ${fontSize}px;` : '',
            x_expand: true,
            y_expand: true,
            x_align: align,
            y_align: align,
        });
        this._output.clutter_text.line_wrap = !isFigure && this.variant !== 'terminal';
        this._output.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        if (isCentered)
            this._output.clutter_text.line_alignment = Pango.Alignment.CENTER;
        root.add_child(this._output);
        return root;
    }

    /** @returns {boolean} */
    get activatable() {
        return Boolean(this.config.enabled && this.config.command);
    }

    /** Pulsar vuelve a ejecutar el comando sin esperar al intervalo. */
    activate() {
        this.refresh();
    }

    start() {
        if (!this.config.command)
            this._output.text = _('Escribe un comando en Preferencias > Widgets');
        else if (!this.config.enabled)
            this._output.text = _('Comando desactivado. Activalo en Preferencias > Widgets');
        else
            this.refresh();
    }

    refresh() {
        // Una ejecucion a la vez: un comando lento no debe acumular procesos.
        if (this._running || !this.config.enabled || !this.config.command)
            return;
        this._running = true;
        this.runTask(async () => {
            try {
                await this._execute();
            } finally {
                this._running = false;
                if (!this.destroyed)
                    this.scheduleOnce('run', this._intervalSeconds(), () => this.refresh());
            }
        }, error => {
            this._output.text = error.message;
        });
    }

    /** @returns {number} */
    _intervalSeconds() {
        return Math.max(MIN_INTERVAL_SECONDS, Number(this.config.intervalSeconds) || 0);
    }

    async _execute() {
        const process = Gio.Subprocess.new(buildCommandArgv(this.config.command), Gio.SubprocessFlags.STDOUT_PIPE);
        try {
            const [stdout] = await process.communicate_async(null, this.cancellable);
            const text = stdout ? decoder.decode(stdout.toArray()) : '';
            if (!this.destroyed)
                this._output.text = cleanOutput(text, this.variant === 'figure' ? 1 : MAX_LINES) || _('(sin salida)');
        } catch (error) {
            process.force_exit();
            throw error;
        }
    }
}
