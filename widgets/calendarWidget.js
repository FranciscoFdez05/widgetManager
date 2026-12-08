/**
 * Widget de calendario con cinco modelos: mes completo con el dia actual
 * resaltado, dia destacado (numero grande con dia de la semana y mes),
 * semana actual en una fila, progreso del ano (dia del ano y barra) y
 * proximos dias (hoy y los siguientes, uno por fila).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Graphene from 'gi://Graphene';
import St from 'gi://St';

import {buildMonthMatrix, weekdayOrder} from '../core/calendarModel.js';
import {yearProgress} from '../core/widgetGraphics.js';
import {makeBox} from '../shell/compat.js';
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
        if (key === this._renderedDate)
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
            text: `dia de ${progress.daysInYear} - semana ${now.get_week_of_year()}`,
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
            text: `${Math.floor(progress.fraction * 100)} % del ano`,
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
                text: isToday ? 'Hoy' : date.format('%A'),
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
