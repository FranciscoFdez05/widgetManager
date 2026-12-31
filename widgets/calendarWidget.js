/**
 * Widget de calendario con seis modelos: mes completo con el dia actual
 * resaltado, dia destacado (numero grande con dia de la semana y mes),
 * semana actual en una fila, progreso del ano (dia del ano y barra),
 * proximos dias (hoy y los siguientes, uno por fila) y agenda (proximos
 * eventos de los calendarios de GNOME).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {buildMonthMatrix, weekdayOrder} from '../core/calendarModel.js';
import {calendarDays} from '../core/countdownModel.js';
import {_} from '../core/i18n.js';
import {yearProgress} from '../core/widgetGraphics.js';
import {CalendarEvents} from '../shell/calendarEvents.js';
import {makeBox, makeScrollView} from '../shell/compat.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

// 4 de enero de 1970 fue domingo: sirve de referencia para obtener los
// nombres localizados de los dias sin depender del calendario actual.
const REFERENCE_SUNDAY = {year: 1970, month: 1, day: 4};
const CHECK_DATE_SECONDS = 60;
const WEEKEND_DAYS = new Set([0, 6]);
// Proporcion entre la altura de la tarjeta y el numero del modelo "dia".
const DAY_FONT_RATIO = 0.45;
const YEAR_FONT_RATIO = 0.22;
const STRIP_DAYS = 4;
const AGENDA_DAYS = 7;
const MAX_AGENDA_EVENTS = 20;

export class CalendarWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const box = makeBox(true, {style_class: 'wm-calendar', x_expand: true, y_expand: true});
        this._title = new St.Label({
            style_class: 'wm-calendar-title',
            style: `color: ${this.theme.accentColor};`,
        });
        this._grid = makeBox(true, {style_class: 'wm-calendar-grid', x_expand: true, y_expand: true});
        box.add_child(this._title);
        box.add_child(this._grid);
        return box;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Abre la aplicacion configurada o la de calendario por defecto. */
    activate() {
        this.services.launcher.launchApp(this.config.appId, DEFAULT_APPS.calendar);
    }

    start() {
        this._renderedDate = null;
        if (this.variant === 'agenda')
            this._events = new CalendarEvents(() => this._renderAgenda());
        this._refresh();
        this.addInterval(CHECK_DATE_SECONDS, () => {
            this._refresh();
            return true;
        });
    }

    /** Al despertar de una suspension el dia puede haber cambiado. */
    refresh() {
        this._refresh();
    }

    /** Redibuja solo cuando cambia el dia, no en cada comprobacion. */
    _refresh() {
        const now = GLib.DateTime.new_now_local();
        const key = now.format('%F');
        // La agenda tambien cambia durante el dia, al terminar cada evento.
        if (key === this._renderedDate && this.variant !== 'agenda')
            return;
        this._renderedDate = key;
        this._render(now);
    }

    /**
     * @param {GLib.DateTime} now
     */
    _render(now) {
        if (this.variant === 'day')
            this._renderDay(now);
        else if (this.variant === 'week')
            this._renderWeek(now);
        else if (this.variant === 'year')
            this._renderYear(now);
        else if (this.variant === 'strip')
            this._renderStrip(now);
        else if (this.variant === 'agenda')
            this._renderAgenda();
        else
            this._renderMonth(now);
    }

    /**
     * @param {GLib.DateTime} now
     */
    _renderDay(now) {
        this._title.text = now.format('%A');
        this._grid.destroy_all_children();
        const fontSize = Math.max(24, Math.round(this.size.height * DAY_FONT_RATIO));
        this._grid.add_child(new St.Label({
            text: String(now.get_day_of_month()),
            style_class: 'wm-calendar-big-day',
            style: `font-size: ${fontSize}px;`,
            x_align: Clutter.ActorAlign.CENTER,
            y_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        this._grid.add_child(new St.Label({
            text: now.format('%B %Y'),
            style_class: 'wm-calendar-weekday',
            x_align: Clutter.ActorAlign.CENTER,
        }));
    }

    /** Eventos de los proximos dias. */
    _renderAgenda() {
        const now = new Date();
        const until = new Date(now.getFullYear(), now.getMonth(), now.getDate() + AGENDA_DAYS);
        const events = this._events.read(now, until).slice(0, MAX_AGENDA_EVENTS);
        // Se comprueba cada minuto: sin cambios no se toca nada, para no
        // perder el desplazamiento de la lista.
        const signature = JSON.stringify([now.toDateString(), events]);
        if (signature === this._agendaSignature)
            return;
        this._agendaSignature = signature;

        this._title.text = _('Agenda');
        this._grid.destroy_all_children();
        if (events.length === 0) {
            this._grid.add_child(new St.Label({
                text: this._events.available ? _('Sin eventos en los proximos dias') : _('Agenda no disponible'),
                style_class: 'wm-body',
            }));
            return;
        }
        const list = makeBox(true, {x_expand: true});
        events.forEach(event => list.add_child(this._buildAgendaRow(event, now)));
        this._grid.add_child(makeScrollView(list, {x_expand: true, y_expand: true}));
    }

    /**
     * @param {import('../shell/calendarEvents.js').AgendaEvent} event
     * @param {Date} now
     * @returns {St.BoxLayout}
     */
    _buildAgendaRow(event, now) {
        const row = makeBox(false, {style_class: 'wm-agenda-row', x_expand: true});
        row.add_child(new St.Widget({
            style_class: 'wm-agenda-mark',
            style: `background-color: ${this.theme.accentColor};`,
        }));
        const texts = makeBox(true, {x_expand: true});
        const title = new St.Label({text: event.title || _('Sin titulo'), style_class: 'wm-agenda-title', x_expand: true});
        title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        texts.add_child(title);
        texts.add_child(new St.Label({text: this._agendaWhen(event, now), style_class: 'wm-soft'}));
        row.add_child(texts);
        return row;
    }

    /**
     * @param {import('../shell/calendarEvents.js').AgendaEvent} event
     * @param {Date} now
     * @returns {string} Dia y hora; sin hora si dura dias completos.
     */
    _agendaWhen({start, end}, now) {
        const toDateTime = date => GLib.DateTime.new_from_unix_local(Math.floor(date.getTime() / 1000));
        const offset = calendarDays(now, start);
        const day = offset <= 0 ? _('Hoy') : offset === 1 ? _('Manana') : toDateTime(start).format('%A %e');
        const isMidnight = date => date.getHours() === 0 && date.getMinutes() === 0;
        if (isMidnight(start) && isMidnight(end) && end > start)
            return day;
        const format = this.settings.get_boolean('clock-24h') ? '%H:%M' : '%I:%M %p';
        return `${day}, ${toDateTime(start).format(format)} - ${toDateTime(end).format(format)}`;
    }

    destroy() {
        this._events?.destroy();
        this._events = null;
        super.destroy();
    }

    /**
     * Dia del ano en grande, barra con lo transcurrido y semana ISO.
     *
     * @param {GLib.DateTime} now
     */
    _renderYear(now) {
        const progress = yearProgress(new Date(now.get_year(), now.get_month() - 1, now.get_day_of_month(),
            now.get_hour(), now.get_minute()));
        this._title.text = String(now.get_year());
        this._grid.destroy_all_children();
        const fontSize = Math.max(22, Math.round(this.size.height * YEAR_FONT_RATIO));
        this._grid.add_child(new St.Label({
            text: String(progress.dayOfYear),
            style_class: 'wm-calendar-big-day',
            style: `font-size: ${fontSize}px;`,
            y_expand: true,
            y_align: Clutter.ActorAlign.END,
        }));
        this._grid.add_child(new St.Label({
            text: _`dia de ${progress.daysInYear} - semana ${now.get_week_of_year()}`,
            style_class: 'wm-calendar-weekday',
        }));

        const track = new St.Widget({style_class: 'wm-bar-track wm-calendar-year-track',
            layout_manager: new Clutter.BinLayout(), x_expand: true});
        // Escalado en X desde la izquierda, como las barras del monitor del
        // sistema: no hace falta conocer el ancho real de la pista.
        track.add_child(new St.Widget({
            style_class: 'wm-bar-fill',
            style: `background-color: ${this.theme.accentColor};`,
            x_expand: true,
            y_expand: true,
            pivot_point: new Graphene.Point({x: 0, y: 0.5}),
            scale_x: progress.fraction,
        }));
        this._grid.add_child(track);
        this._grid.add_child(new St.Label({
            text: _`${Math.floor(progress.fraction * 100)} % del ano`,
            style_class: 'wm-calendar-weekday',
            x_align: Clutter.ActorAlign.END,
        }));
    }

    /**
     * Hoy y los dias siguientes, uno por fila, con hoy resaltado.
     *
     * @param {GLib.DateTime} now
     */
    _renderStrip(now) {
        this._title.text = now.format('%B %Y');
        this._grid.destroy_all_children();
        for (let offset = 0; offset < STRIP_DAYS; offset++) {
            const date = now.add_days(offset);
            const isToday = offset === 0;
            const row = makeBox(false, {
                style_class: 'wm-calendar-strip-day',
                style: isToday ? `background-color: ${this.theme.accentColor}; color: #ffffff;` : '',
                x_expand: true,
                y_expand: true,
            });
            row.add_child(new St.Label({
                text: date.format('%e').trim(),
                style_class: 'wm-calendar-strip-number',
                y_align: Clutter.ActorAlign.CENTER,
            }));
            row.add_child(new St.Label({
                text: isToday ? _('Hoy') : date.format('%A'),
                style_class: 'wm-calendar-strip-name',
                x_expand: true,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            this._grid.add_child(row);
        }
    }

    /**
     * @param {GLib.DateTime} now
     */
    _renderWeek(now) {
        const today = now.get_day_of_month();
        const firstDay = this.settings.get_int('calendar-first-day');
        const weeks = buildMonthMatrix(now.get_year(), now.get_month() - 1, firstDay);
        const currentWeek = weeks.find(week => week.some(cell => cell.inMonth && cell.day === today)) ?? weeks[0];

        this._title.text = now.format('%B %Y');
        this._grid.destroy_all_children();
        this._grid.add_child(this._buildWeekdayRow(firstDay));
        const row = makeBox(false, {x_expand: true, y_expand: true});
        for (const cell of currentWeek)
            row.add_child(this._buildDayCell(cell, cell.inMonth && cell.day === today));
        this._grid.add_child(row);
    }

    /**
     * @param {GLib.DateTime} now
     */
    _renderMonth(now) {
        const year = now.get_year();
        const monthIndex = now.get_month() - 1;
        const today = now.get_day_of_month();
        const firstDay = this.settings.get_int('calendar-first-day');

        this._title.text = now.format('%B %Y');
        this._grid.destroy_all_children();
        this._grid.add_child(this._buildWeekdayRow(firstDay));

        for (const week of buildMonthMatrix(year, monthIndex, firstDay)) {
            const row = makeBox(false, {x_expand: true, y_expand: true});
            for (const cell of week)
                row.add_child(this._buildDayCell(cell, cell.inMonth && cell.day === today));
            this._grid.add_child(row);
        }
    }

    /**
     * @param {number} firstDay
     * @returns {St.BoxLayout}
     */
    _buildWeekdayRow(firstDay) {
        const row = makeBox(false, {x_expand: true});
        for (const weekday of weekdayOrder(firstDay)) {
            const date = GLib.DateTime.new_local(
                REFERENCE_SUNDAY.year, REFERENCE_SUNDAY.month, REFERENCE_SUNDAY.day + weekday, 0, 0, 0);
            row.add_child(new St.Label({
                text: date.format('%a').slice(0, 2),
                style_class: 'wm-calendar-weekday',
                x_expand: true,
                x_align: Clutter.ActorAlign.CENTER,
            }));
        }
        return row;
    }

    /**
     * @param {import('../core/calendarModel.js').DayCell} cell
     * @param {boolean} isToday
     * @returns {St.Label}
     */
    _buildDayCell(cell, isToday) {
        const styleClasses = ['wm-calendar-day'];
        if (!cell.inMonth)
            styleClasses.push('wm-calendar-day-outside');

        let style = '';
        if (isToday)
            style = `background-color: ${this.theme.accentColor}; color: #ffffff;`;
        else if (cell.inMonth && WEEKEND_DAYS.has(cell.weekday))
            style = `color: ${this.theme.accentColor};`;

        return new St.Label({
            text: String(cell.day),
            style_class: styleClasses.join(' '),
            style,
            x_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        });
    }
}
