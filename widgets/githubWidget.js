/**
 * Widget de contribuciones de GitHub: total del ultimo ano, rachas y mapa
 * de calor de las ultimas semanas. Pulsar la tarjeta abre el perfil.
 *
 * Modelos: completo (cifras y mapa), solo mapa, solo cifras, racha (dias
 * seguidos en grande) y ultima semana (un bloque por dia de los ultimos 7).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {buildContributionsUrl, computeStreaks, lastWeeks, parseContributions} from '../core/githubContributions.js';
import {hexToRgba} from '../core/theme.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

const REFRESH_SECONDS = 60 * 60;
const RETRY_SECONDS = 10 * 60;
const CACHE_SECONDS = 30 * 60;
const LEVEL_ALPHA = [0.12, 0.35, 0.55, 0.78, 1];
const CELL_GAP = 3;
const STATS_WIDTH = 150;
const WEEK_DAYS = 7;
/** Modelos con su propia composicion, sin columna de cifras ni mapa. */
const SUMMARY_VARIANTS = new Set(['streak', 'week']);

export class GithubWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        if (SUMMARY_VARIANTS.has(this.variant))
            return this._buildSummary();
        const root = makeBox(false, {style_class: 'wm-github', x_expand: true, y_expand: true});
        const showStats = this.variant !== 'heatmap';
        const showHeatmap = this.variant !== 'stats';

        // Las etiquetas existen siempre (_render y los errores las usan), pero
        // solo se anaden al arbol si el modelo muestra las cifras.
        const stats = makeBox(true, {
            style_class: 'wm-github-stats',
            x_expand: !showHeatmap,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._user = new St.Label({style_class: 'wm-github-user', text: `@${this.config.username || '?'}`});
        this._total = new St.Label({style_class: 'wm-github-total', text: '--', style: `color: ${this.theme.accentColor};`});
        this._streaks = new St.Label({style_class: 'wm-github-detail'});
        [this._user, this._total, new St.Label({text: 'contribuciones (12 meses)', style_class: 'wm-github-detail'}),
            this._streaks].forEach(child => stats.add_child(child));

        this._heatmap = makeBox(false, {style_class: 'wm-github-heatmap', x_expand: true,
            x_align: showStats ? Clutter.ActorAlign.END : Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER});
        this._stats = stats;
        root.add_child(stats);
        root.add_child(this._heatmap);
        if (!showStats)
            stats.hide();
        if (!showHeatmap)
            this._heatmap.hide();
        return root;
    }

    /**
     * Racha o ultima semana. `_stats` y `_streaks` apuntan a esta columna
     * y a su linea de detalle para que los avisos se vean igual que en el
     * resto de modelos.
     *
     * @returns {St.BoxLayout}
     */
    _buildSummary() {
        const root = makeBox(true, {style_class: 'wm-github wm-github-stats', x_expand: true, y_expand: true});
        this._stats = root;
        this._user = new St.Label({style_class: 'wm-github-user', text: `@${this.config.username || '?'}`});
        this._streaks = new St.Label({style_class: 'wm-github-detail'});
        root.add_child(this._user);
        if (this.variant === 'streak') {
            this._total = new St.Label({style_class: 'wm-github-total wm-github-streak', text: '--',
                style: `color: ${this.theme.accentColor};`, y_expand: true, y_align: Clutter.ActorAlign.END});
            root.add_child(this._total);
            root.add_child(new St.Label({text: _('dias seguidos contribuyendo'), style_class: 'wm-github-detail'}));
        } else {
            this._week = makeBox(false, {style_class: 'wm-github-week-row', x_expand: true, y_expand: true});
            root.add_child(this._week);
        }
        root.add_child(this._streaks);
        return root;
    }

    /** @returns {boolean} */
    get activatable() {
        return Boolean(this.config.username);
    }

    activate() {
        this.services.launcher.openUri(`https://github.com/${encodeURIComponent(this.config.username.trim())}`);
    }

    start() {
        let url;
        try {
            url = buildContributionsUrl(this.config.username);
        } catch {
            this._showMessage(_('Indica tu usuario en Preferencias > Widgets'));
            return;
        }
        this._url = url;
        this._load(url);
    }

    /** @returns {boolean} */
    get usesNetwork() {
        return true;
    }

    refresh() {
        if (this._url)
            this._load(this._url);
    }

    /**
     * @param {string} url
     */
    _load(url) {
        this.runTask(async () => {
            const html = await this.services.http.getText(url, {cancellable: this.cancellable, cacheSeconds: CACHE_SECONDS});
            if (this.destroyed)
                return;
            this._render(parseContributions(html));
            this._scheduleNext(url, REFRESH_SECONDS);
        }, error => {
            this._showMessage(_('Sin datos de GitHub'));
            console.warn(`[widget-manager] GitHub: ${error.message}`);
            this._scheduleNext(url, RETRY_SECONDS);
        });
    }

    /**
     * @param {string} url
     * @param {number} seconds
     */
    _scheduleNext(url, seconds) {
        this.scheduleOnce('load', seconds, () => this._load(url));
    }

    /**
     * Los avisos van en la columna de cifras; en el modelo "solo mapa" se
     * muestra esa columna para que el aviso no quede oculto.
     *
     * @param {string} message
     */
    _showMessage(message) {
        this._streaks.text = message;
        this._stats.show();
    }

    /**
     * @param {{total: number | null, days: Array<{date: string, level: number}>}} data
     */
    _render({total, days}) {
        const today = GLib.DateTime.new_now_local().format('%F');
        const streaks = computeStreaks(days, today);
        if (SUMMARY_VARIANTS.has(this.variant)) {
            this._renderSummary(total, days, today, streaks);
            return;
        }
        this._total.text = total === null ? String(days.filter(day => day.level > 0).length) : String(total);
        this._streaks.text = _`Racha ${streaks.current}d · maxima ${streaks.longest}d`;
        this._stats.visible = this.variant !== 'heatmap';
        if (this.variant === 'stats')
            return;

        // El mapa ocupa el ancho que queda; el tamano de celda sale de la
        // altura (7 filas) y el numero de semanas de lo que cabe a lo ancho.
        const cell = Math.max(6, Math.floor((this.size.height - 32 - 6 * CELL_GAP) / 7));
        const statsWidth = this.variant === 'heatmap' ? 0 : STATS_WIDTH;
        const availableWidth = Math.max(0, this.size.width - statsWidth - 32);
        const fitWeeks = Math.max(1, Math.floor((availableWidth + CELL_GAP) / (cell + CELL_GAP)));
        const weeks = Math.min(fitWeeks, Number(this.config.weeks) || 26);

        this._heatmap.destroy_all_children();
        for (const week of lastWeeks(days, weeks)) {
            const column = makeBox(true, {style_class: 'wm-github-week'});
            for (const day of week) {
                column.add_child(new St.Widget({
                    style_class: 'wm-github-day',
                    style: `width: ${cell}px; height: ${cell}px; background-color: ${
                        hexToRgba(this.theme.accentColor, LEVEL_ALPHA[day.level] ?? LEVEL_ALPHA[0])};`,
                }));
            }
            this._heatmap.add_child(column);
        }
    }

    /**
     * @param {number | null} total - Contribuciones del ultimo ano, si GitHub las da.
     * @param {Array<{date: string, level: number}>} days
     * @param {string} today - `YYYY-MM-DD`.
     * @param {{current: number, longest: number}} streaks
     */
    _renderSummary(total, days, today, streaks) {
        const totalText = total === null ? '' : _` · ${total} en 12 meses`;
        if (this.variant === 'streak') {
            this._total.text = String(streaks.current);
            this._streaks.text = _`Maxima ${streaks.longest}d${totalText}`;
            return;
        }

        const recent = days.filter(day => day.date <= today).slice(-WEEK_DAYS);
        this._week.destroy_all_children();
        for (const day of recent)
            this._week.add_child(this._buildWeekDay(day));
        const active = recent.filter(day => day.level > 0).length;
        this._streaks.text = _`${active} de ${recent.length} dias con actividad`;
    }

    /**
     * Columna con un bloque del color del nivel y la inicial del dia.
     *
     * @param {{date: string, level: number}} day
     * @returns {St.BoxLayout}
     */
    _buildWeekDay(day) {
        const [year, month, dayOfMonth] = day.date.split('-').map(Number);
        const date = GLib.DateTime.new_local(year, month, dayOfMonth, 0, 0, 0);
        const column = makeBox(true, {x_expand: true, y_expand: true, style_class: 'wm-github-week-day'});
        column.add_child(new St.Widget({
            style_class: 'wm-github-week-block',
            style: `background-color: ${hexToRgba(this.theme.accentColor, LEVEL_ALPHA[day.level] ?? LEVEL_ALPHA[0])};`,
            x_expand: true,
            y_expand: true,
        }));
        column.add_child(new St.Label({text: date ? date.format('%a').slice(0, 2) : '', style_class: 'wm-github-detail',
            x_align: Clutter.ActorAlign.CENTER}));
        return column;
    }
}
