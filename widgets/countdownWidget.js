/**
 * Widget de cuenta atras hasta una fecha. Modelos: dias, detallado (dias,
 * horas y minutos), minimalista, semanas y destacada (fondo de acento).
 * Pasada la fecha cuenta el tiempo transcurrido.
 */

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {calendarDays, parseTarget, remainingTime} from '../core/countdownModel.js';
import {_} from '../core/i18n.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 15;
const FIGURE_RATIO = Object.freeze({days: 0.4, detailed: 0.24, minimal: 0.26, weeks: 0.3, banner: 0.34});

export class CountdownWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const isBanner = this.variant === 'banner';
        const align = this.variant === 'minimal' ? Clutter.ActorAlign.START : Clutter.ActorAlign.CENTER;
        this._target = parseTarget(this.config.target);

        const root = makeBox(true, {
            style_class: isBanner ? 'wm-accent-panel' : '',
            style: isBanner ? `background-color: ${this.theme.accentColor};` : '',
            x_expand: true,
            y_expand: true,
        });
        const title = new St.Label({
            text: this.config.title || _('Cuenta atras'),
            style_class: 'wm-heading',
            style: isBanner ? '' : `color: ${this.theme.accentColor};`,
            x_align: align,
        });
        title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        root.add_child(title);

        if (!this._target) {
            const label = new St.Label({
                text: _('Pon una fecha en Preferencias > Widgets (AAAA-MM-DD)'), style_class: 'wm-body', y_expand: true,
            });
            label.clutter_text.line_wrap = true;
            root.add_child(label);
            return root;
        }

        const fontSize = Math.max(18, Math.round(this.size.height * FIGURE_RATIO[this.variant]));
        const figures = makeBox(false, {x_expand: true, y_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._figures = Array.from({length: {detailed: 3, weeks: 2}[this.variant] ?? 1}, () => {
            const column = makeBox(true, {x_expand: true});
            const value = new St.Label({style_class: 'wm-figure', style: `font-size: ${fontSize}px;`, x_align: align});
            const unit = new St.Label({style_class: 'wm-soft', x_align: align});
            column.add_child(value);
            column.add_child(unit);
            figures.add_child(column);
            return {value, unit};
        });
        this._status = new St.Label({style_class: 'wm-soft', x_align: align});
        root.add_child(figures);
        root.add_child(this._status);
        return root;
    }

    start() {
        if (!this._target)
            return;
        this.refresh();
        this.addInterval(REFRESH_SECONDS, () => {
            this.refresh();
            return true;
        });
    }

    refresh() {
        if (!this._target)
            return;
        const now = new Date();
        const {date} = this._target;
        const difference = calendarDays(now, date);
        const days = Math.abs(difference);
        const pairs = {
            detailed: () => {
                const left = remainingTime(now, date);
                return [[left.days, _('dias')], [left.hours, _('horas')], [left.minutes, _('min')]];
            },
            weeks: () => [[Math.floor(days / 7), _('semanas')], [days % 7, _('dias')]],
        }[this.variant]?.() ?? [[days, days === 1 ? _('dia') : _('dias')]];
        pairs.forEach(([value, unit], index) => {
            this._figures[index].value.text = String(value);
            this._figures[index].unit.text = unit;
        });
        if (difference === 0)
            this._status.text = _('Es hoy');
        else
            this._status.text = difference < 0 ? _('Ya ha pasado') : date.toLocaleDateString();
    }
}
