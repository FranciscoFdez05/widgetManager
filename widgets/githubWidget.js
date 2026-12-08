/**
 * Widget de contribuciones de GitHub: total del ultimo ano, rachas y mapa
 * de calor de las ultimas semanas. Pulsar la tarjeta abre el perfil.
 *
 * Modelos: completo (cifras y mapa), solo mapa y solo cifras.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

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

export class GithubWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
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
            this._showMessage('Indica tu usuario en Preferencias > Widgets');
            return;
        }
        this._load(url);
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
            this._showMessage('Sin datos de GitHub');
            console.warn(`[widget-manager] GitHub: ${error.message}`);
            this._scheduleNext(url, RETRY_SECONDS);
        });
    }

    /**
     * @param {string} url
     * @param {number} seconds
     */
    _scheduleNext(url, seconds) {
        this.addInterval(seconds, () => {
            this._load(url);
            return false;
        });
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
        this._total.text = total === null ? String(days.filter(day => day.level > 0).length) : String(total);
        this._streaks.text = `Racha ${streaks.current}d · maxima ${streaks.longest}d`;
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
}
