/**
 * Factory de widgets: traduce el tipo guardado en la disposicion a la clase
 * que lo dibuja. Para anadir un widget basta con registrarlo aqui y en
 * `core/widgetCatalog.js`.
 */

import {CalendarWidget} from './calendarWidget.js';
import {ClockWidget} from './clockWidget.js';
import {GithubWidget} from './githubWidget.js';
import {MediaWidget} from './mediaWidget.js';
import {NotesWidget} from './notesWidget.js';
import {PomodoroWidget} from './pomodoroWidget.js';
import {RssWidget} from './rssWidget.js';
import {SolarWidget} from './solarWidget.js';
import {SystemWidget} from './systemWidget.js';
import {WeatherWidget} from './weatherWidget.js';
import {WorldClockWidget} from './worldClockWidget.js';

const WIDGET_CLASSES = new Map([
    ['clock', ClockWidget],
    ['calendar', CalendarWidget],
    ['notes', NotesWidget],
    ['system', SystemWidget],
    ['media', MediaWidget],
    ['weather', WeatherWidget],
    ['solar', SolarWidget],
    ['rss', RssWidget],
    ['github', GithubWidget],
    ['pomodoro', PomodoroWidget],
    ['worldClock', WorldClockWidget],
]);

/** Error de dominio para tipos sin implementacion registrada. */
export class UnknownWidgetError extends Error {
    /**
     * @param {string} type
     */
    constructor(type) {
        super(`No hay implementacion para el widget "${type}"`);
        this.name = 'UnknownWidgetError';
    }
}

/**
 * @param {import('./baseWidget.js').WidgetContext} context
 * @returns {import('./baseWidget.js').BaseWidget}
 * @throws {UnknownWidgetError} Si el tipo no esta registrado.
 */
export function createWidget(context) {
    const WidgetClass = WIDGET_CLASSES.get(context.entry.type);
    if (!WidgetClass)
        throw new UnknownWidgetError(context.entry.type);
    return new WidgetClass(context);
}
