/**
 * Eventos de los calendarios de GNOME (locales, Google, Nextcloud...).
 *
 * Se leen de la fuente que ya usa el menu de la fecha de la barra. El
 * servicio org.gnome.Shell.CalendarServer solo admite un intervalo de fechas
 * a la vez: consultarlo aparte dejaria sin eventos al menu de la shell.
 *
 * `_calendar` y `_eventSource` son privados; si GNOME los cambia, la agenda
 * se muestra como no disponible en lugar de fallar.
 */

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

/**
 * @typedef {object} AgendaEvent
 * @property {string} title
 * @property {Date} start
 * @property {Date} end
 */

export class CalendarEvents {
    /**
     * @param {() => void} onChanged
     */
    constructor(onChanged) {
        this._calendar = Main.panel.statusArea.dateMenu?._calendar ?? null;
        this._source = this._calendar?._eventSource ?? null;
        /** @type {Array<AgendaEvent>} */
        this._cache = [];
        this._handlerId = this._source?.connect('changed', () => onChanged()) ?? 0;
    }

    /** @returns {boolean} */
    get available() {
        return typeof this._source?.getEvents === 'function';
    }

    /**
     * @param {Date} begin
     * @param {Date} end
     * @returns {Array<AgendaEvent>} Ordenados por inicio.
     */
    read(begin, end) {
        if (!this.available || !this._showsMonthOf(begin))
            return this._cache.filter(event => event.end > begin);
        this._cache = this._source.getEvents(begin, end)
            .map(event => ({title: event.summary ?? '', start: event.date, end: event.end}))
            .sort((a, b) => a.start - b.start);
        return this._cache;
    }

    /**
     * La fuente solo tiene cargado el mes que se mira en el menu. Si el
     * usuario navega a otro, se sigue mostrando lo ultimo leido.
     *
     * @param {Date} date
     * @returns {boolean}
     */
    _showsMonthOf(date) {
        const shown = this._calendar._selectedDate;
        return !(shown instanceof Date) ||
            (shown.getMonth() === date.getMonth() && shown.getFullYear() === date.getFullYear());
    }

    destroy() {
        if (this._handlerId)
            this._source.disconnect(this._handlerId);
        this._handlerId = 0;
        this._source = null;
        this._calendar = null;
    }
}
