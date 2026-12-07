/**
 * Widget de calendario mensual con el dia actual resaltado.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {buildMonthMatrix, weekdayOrder} from '../core/calendarModel.js';
import {makeBox} from '../shell/compat.js';
import {DEFAULT_APPS} from '../shell/launcher.js';
import {BaseWidget} from './baseWidget.js';

// 4 de enero de 1970 fue domingo: sirve de referencia para obtener los
// nombres localizados de los dias sin depender del calendario actual.
const REFERENCE_SUNDAY = {year: 1970, month: 1, day: 4};
const CHECK_DATE_SECONDS = 60;
const WEEKEND_DAYS = new Set([0, 6]);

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
