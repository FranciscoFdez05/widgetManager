/**
 * Widget de reloj con seis modelos: digital con fecha opcional,
 * analogico, minimalista (hora y fecha en una linea, alineadas a la
 * izquierda), vertical (horas encima de minutos), binario (digitos BCD en
 * puntos) y en palabras (la hora como se dice, redondeada a cinco minutos).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {timeInWords} from '../core/clockWords.js';
import {binaryClockColumns, clockHandAngles} from '../core/widgetGraphics.js';
import {makeBox} from '../shell/compat.js';
import {createDrawingArea, drawBinaryClock, drawClockFace} from '../shell/drawing.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

// Proporcion entre la altura de la tarjeta y el tamano de la hora: con ella
// el texto escala al redimensionar sin desbordar en las tarjetas bajas.
const TIME_FONT_RATIO = 0.36;
const STACKED_FONT_RATIO = 0.3;
const MINIMAL_FONT_RATIO = 0.42;
const WORDS_FONT_RATIO = 0.2;
const MIN_TIME_FONT_PX = 18;

export class ClockWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        switch (this.variant) {
        case 'analog':
            return this._buildAnalog();
        case 'minimal':
            return this._buildMinimal();
        case 'stacked':
            return this._buildStacked();
        case 'binary':
            return this._buildBinary();
        case 'words':
            return this._buildWords();
        default:
            return this._buildDigital();
        }
    }

    /** @returns {St.BoxLayout} */
    _buildDigital() {
        const box = this._centeredBox('wm-clock');
        this._timeLabel = this._label('wm-clock-time', TIME_FONT_RATIO);
        box.add_child(this._timeLabel);
        this._addDateLabel(box, Clutter.ActorAlign.CENTER);
        return box;
    }

    /** @returns {St.BoxLayout} */
    _buildAnalog() {
        const box = makeBox(true, {style_class: 'wm-clock', x_expand: true, y_expand: true});
        this._face = createDrawingArea((cr, width, height) => drawClockFace(cr, width, height, {
            angles: this._angles ?? clockHandAngles(0, 0, 0),
            foreground: this.theme.foregroundColor,
            accent: this.theme.accentColor,
            showSeconds: Boolean(this.config.showSeconds),
        }));
        box.add_child(this._face);
        this._addDateLabel(box, Clutter.ActorAlign.CENTER);
        return box;
    }

    /** @returns {St.BoxLayout} */
    _buildMinimal() {
        const box = makeBox(true, {
            style_class: 'wm-clock wm-clock-minimal',
            x_expand: true,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._timeLabel = this._label('wm-clock-time wm-clock-time-light', MINIMAL_FONT_RATIO);
        this._timeLabel.x_align = Clutter.ActorAlign.START;
        box.add_child(this._timeLabel);
        this._addDateLabel(box, Clutter.ActorAlign.START);
        return box;
    }

    /** @returns {St.BoxLayout} */
    _buildStacked() {
        const box = this._centeredBox('wm-clock wm-clock-stacked');
        this._hoursLabel = this._label('wm-clock-time', STACKED_FONT_RATIO);
        this._minutesLabel = this._label('wm-clock-time', STACKED_FONT_RATIO);
        this._minutesLabel.style += ` color: ${this.theme.accentColor};`;
        box.add_child(this._hoursLabel);
        box.add_child(this._minutesLabel);
        return box;
    }

    /** @returns {St.BoxLayout} Puntos BCD de horas, minutos y segundos. */
    _buildBinary() {
        const box = makeBox(true, {style_class: 'wm-clock', x_expand: true, y_expand: true});
        this._binary = createDrawingArea((cr, width, height) => drawBinaryClock(cr, width, height, {
            columns: this._bits ?? binaryClockColumns(0, 0, 0),
            foreground: this.theme.foregroundColor,
            accent: this.theme.accentColor,
        }));
        box.add_child(this._binary);
        this._addDateLabel(box, Clutter.ActorAlign.CENTER);
        return box;
    }

    /** @returns {St.BoxLayout} Frase alineada a la izquierda que puede ocupar varias lineas. */
    _buildWords() {
        const box = makeBox(true, {
            style_class: 'wm-clock wm-clock-minimal',
            x_expand: true,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._wordsLabel = this._label('wm-clock-words', WORDS_FONT_RATIO);
        this._wordsLabel.x_align = Clutter.ActorAlign.START;
        this._wordsLabel.clutter_text.line_wrap = true;
        box.add_child(this._wordsLabel);
        this._addDateLabel(box, Clutter.ActorAlign.START);
        return box;
    }

    /**
     * @param {string} styleClass
     * @returns {St.BoxLayout}
     */
    _centeredBox(styleClass) {
        return makeBox(true, {
            style_class: styleClass,
            x_expand: true,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
            x_align: Clutter.ActorAlign.CENTER,
        });
    }

    /**
     * Etiqueta cuyo tamano de letra sale de la altura de la tarjeta.
     *
     * @param {string} styleClass
     * @param {number} ratio
     * @returns {St.Label}
     */
    _label(styleClass, ratio) {
        const fontSize = Math.max(MIN_TIME_FONT_PX, Math.round(this.size.height * ratio));
        return new St.Label({
            style_class: styleClass,
            style: `font-size: ${fontSize}px;`,
            x_align: Clutter.ActorAlign.CENTER,
        });
    }

    /**
     * @param {St.BoxLayout} box
     * @param {Clutter.ActorAlign} align
     */
    _addDateLabel(box, align) {
        if (!this.config.showDate)
            return;
        this._dateLabel = new St.Label({
            style_class: 'wm-clock-date',
            style: `color: ${this.theme.accentColor};`,
            x_align: align,
        });
        box.add_child(this._dateLabel);
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Abre la aplicacion configurada o la de relojes por defecto. */
    activate() {
        this.services.launcher.launchApp(this.config.appId, DEFAULT_APPS.clock);
    }

    start() {
        this._refresh();
        this.addInterval(1, () => {
            this._refresh();
            return true;
        });
    }

    refresh() {
        this._refresh();
    }

    _refresh() {
        const now = GLib.DateTime.new_now_local();
        if (this._timeLabel)
            this._timeLabel.text = now.format(this._timeFormat());
        if (this._hoursLabel) {
            this._hoursLabel.text = now.format(this.settings.get_boolean('clock-24h') ? '%H' : '%I');
            this._minutesLabel.text = now.format('%M');
        }
        if (this._face) {
            this._angles = clockHandAngles(now.get_hour(), now.get_minute(), now.get_second());
            this._face.queue_repaint();
        }
        if (this._binary) {
            this._bits = binaryClockColumns(now.get_hour(), now.get_minute(), now.get_second());
            this._binary.queue_repaint();
        }
        if (this._wordsLabel)
            this._wordsLabel.text = timeInWords(now.get_hour(), now.get_minute());
        if (this._dateLabel)
            this._dateLabel.text = now.format('%A, %e %B');
    }

    /** @returns {string} Formato de GLib.DateTime segun los ajustes. */
    _timeFormat() {
        const use24h = this.settings.get_boolean('clock-24h');
        const seconds = this.config.showSeconds ? ':%S' : '';
        return use24h ? `%H:%M${seconds}` : `%I:%M${seconds} %p`;
    }
}
