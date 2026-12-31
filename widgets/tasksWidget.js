/**
 * Widget de tareas con casillas que se marcan desde el escritorio. Modelos:
 * lista, solo pendientes, progreso, siguiente tarea y posit.
 */

import Clutter from 'gi://Clutter';
import Graphene from 'gi://Graphene';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {parseTasks, taskProgress, toggleTask} from '../core/tasksModel.js';
import {makeBox, makeScrollView} from '../shell/compat.js';
import {openTextDialog} from '../shell/textDialog.js';
import {BaseWidget} from './baseWidget.js';

const FIGURE_RATIO = 0.24;
const DONE_OPACITY = 130;

export class TasksWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const isSticky = this.variant === 'sticky';
        const root = makeBox(true, {
            style_class: isSticky ? 'wm-accent-panel' : '',
            style: isSticky ? `background-color: ${this.theme.accentColor};` : '',
            x_expand: true,
            y_expand: true,
        });
        const tasks = parseTasks(this.config.text);
        root.add_child(new St.Label({
            text: _(this.config.title || 'Tareas'),
            style_class: 'wm-heading',
            style: isSticky ? '' : `color: ${this.theme.accentColor};`,
        }));

        const pending = tasks.map((task, index) => ({...task, index})).filter(task => !task.done);
        if (tasks.length === 0)
            root.add_child(this._message(_('Pulsa para escribir')));
        else if (this.variant === 'progress')
            this._addProgress(root, tasks, pending);
        else if (this.variant === 'next')
            this._addNext(root, pending);
        else if (this.variant === 'pending')
            this._addList(root, pending);
        else
            this._addList(root, tasks.map((task, index) => ({...task, index})));
        return root;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Pulsar fuera de las casillas abre el editor. */
    activate() {
        openTextDialog({
            text: this.config.text ?? '',
            hint: _('Una tarea por linea. Las hechas empiezan por [x].'),
            onSave: text => this.saveConfig({text}),
        });
    }

    /**
     * @param {string} text
     * @returns {St.Label}
     */
    _message(text) {
        return new St.Label({text, style_class: 'wm-body', y_expand: true, y_align: Clutter.ActorAlign.CENTER});
    }

    /**
     * @param {St.BoxLayout} root
     * @param {Array<{text: string, done: boolean, index: number}>} tasks
     */
    _addList(root, tasks) {
        if (tasks.length === 0) {
            root.add_child(this._message(_('Todo hecho')));
            return;
        }
        const list = makeBox(true, {x_expand: true});
        tasks.forEach(task => list.add_child(this._buildTask(task)));
        root.add_child(makeScrollView(list, {x_expand: true, y_expand: true}));
    }

    /**
     * @param {{text: string, done: boolean, index: number}} task
     * @returns {St.Button}
     */
    _buildTask({text, done, index}) {
        const box = makeBox(false, {style_class: 'wm-task-box', x_expand: true});
        box.add_child(new St.Icon({
            icon_name: done ? 'checkbox-checked-symbolic' : 'checkbox-symbolic',
            icon_size: 16,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        const label = new St.Label({text, style_class: 'wm-body', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        box.add_child(label);
        const button = new St.Button({
            style_class: 'wm-task',
            child: box,
            x_expand: true,
            accessible_name: text,
            opacity: done ? DONE_OPACITY : 255,
        });
        // Guardar recrea el widget y destruye este boton: se hace fuera de
        // su propia senal.
        button.connect('clicked', () => this.runIdle(
            () => this.saveConfig({text: toggleTask(this.config.text, index)})));
        return button;
    }

    /**
     * @param {St.BoxLayout} root
     * @param {Array<import('../core/tasksModel.js').Task>} tasks
     * @param {Array<{text: string, done: boolean, index: number}>} pending
     */
    _addProgress(root, tasks, pending) {
        const {done, total, fraction} = taskProgress(tasks);
        const fontSize = Math.max(20, Math.round(this.size.height * FIGURE_RATIO));
        root.add_child(new St.Label({
            text: `${done}/${total}`,
            style_class: 'wm-figure',
            style: `font-size: ${fontSize}px;`,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        const track = new St.Widget({style_class: 'wm-bar-track', layout_manager: new Clutter.BinLayout(), x_expand: true});
        track.add_child(new St.Widget({
            style_class: 'wm-bar-fill',
            style: `background-color: ${this.theme.accentColor};`,
            x_expand: true,
            y_expand: true,
            pivot_point: new Graphene.Point({x: 0, y: 0.5}),
            scale_x: fraction,
        }));
        root.add_child(track);
        root.add_child(pending.length > 0 ? this._buildTask(pending[0]) : this._message(_('Todo hecho')));
    }

    /**
     * @param {St.BoxLayout} root
     * @param {Array<{text: string, done: boolean, index: number}>} pending
     */
    _addNext(root, pending) {
        if (pending.length === 0) {
            root.add_child(this._message(_('Todo hecho')));
            return;
        }
        const button = this._buildTask(pending[0]);
        button.y_expand = true;
        button.y_align = Clutter.ActorAlign.CENTER;
        root.add_child(button);
        root.add_child(new St.Label({text: _`${pending.length} pendientes`, style_class: 'wm-soft'}));
    }
}
