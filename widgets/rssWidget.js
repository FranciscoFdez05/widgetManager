/**
 * Widget de noticias: une varios feeds RSS/Atom y abre cada noticia en el
 * navegador al pulsarla.
 *
 * Modelos: lista (fuente, antiguedad y titular), solo titulares (mas
 * noticias en el mismo espacio), una a una (una noticia grande que rota),
 * compacto (titular y antiguedad en una sola linea) y destacada (la
 * noticia mas reciente en grande y el resto como titulares).
 */

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {formatAge, mergeFeedItems, parseFeed, parseFeedList} from '../core/rssParser.js';
import {nextIndex} from '../core/widgetGraphics.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

const FEED_CACHE_SECONDS = 10 * 60;
const RETRY_SECONDS = 5 * 60;
const ROTATE_SECONDS = 15;

/**
 * Presentacion de una noticia. `featured` es la noticia grande del modelo
 * "una a una" y la primera del modelo "destacada".
 *
 * @typedef {'list' | 'headline' | 'featured' | 'compact'} ItemKind
 */

/** Presentacion de las noticias de cada modelo (la primera, en "destacada"). */
const ITEM_KIND_BY_VARIANT = Object.freeze({
    headlines: 'headline',
    rotating: 'featured',
    compact: 'compact',
    featured: 'headline',
});

export class RssWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const root = makeBox(true, {style_class: 'wm-rss', x_expand: true, y_expand: true});
        root.add_child(new St.Label({
            text: _(this.config.title || 'Noticias'),
            style_class: 'wm-rss-title',
            style: `color: ${this.theme.accentColor};`,
        }));
        this._list = makeBox(true, {x_expand: true, y_expand: true});
        root.add_child(this._list);
        return root;
    }

    start() {
        this._feeds = parseFeedList(this.config.feeds);
        if (this._feeds.length === 0) {
            this._showMessage(_('Anade feeds en Preferencias > Widgets'));
            return;
        }
        this._load();
    }

    /** @returns {boolean} */
    get usesNetwork() {
        return true;
    }

    refresh() {
        if (this._feeds?.length > 0)
            this._load();
    }

    _load() {
        this.runTask(async () => {
            const results = await Promise.allSettled(this._feeds.map(url => this._fetchFeed(url)));
            if (this.destroyed)
                return;
            const lists = results.filter(result => result.status === 'fulfilled').map(result => result.value);
            results.forEach((result, index) => {
                if (result.status === 'rejected')
                    console.warn(`[widget-manager] Feed ${this._feeds[index]}: ${result.reason?.message}`);
            });

            if (lists.length === 0)
                throw new Error('Ningun feed disponible');
            this._render(mergeFeedItems(lists, Number(this.config.maxItems) || 6));
            this._scheduleNext(Math.max(5, Number(this.config.refreshMinutes) || 30) * 60);
        }, error => {
            this._showMessage(_('No se pudieron cargar las noticias'));
            console.warn(`[widget-manager] RSS: ${error.message}`);
            this._scheduleNext(RETRY_SECONDS);
        });
    }

    /**
     * @param {string} url
     * @returns {Promise<Array<import('../core/rssParser.js').FeedItem>>}
     */
    async _fetchFeed(url) {
        const xml = await this.services.http.getText(url, {cancellable: this.cancellable, cacheSeconds: FEED_CACHE_SECONDS});
        return parseFeed(xml).items;
    }

    /**
     * @param {number} seconds
     */
    _scheduleNext(seconds) {
        this.scheduleOnce('load', seconds, () => this._load());
    }

    /**
     * @param {Array<import('../core/rssParser.js').FeedItem>} items
     */
    _render(items) {
        if (this.variant === 'rotating') {
            this._items = items;
            this._rotateIndex = 0;
            this._showRotating();
            this._startRotation();
            return;
        }
        this._list.destroy_all_children();
        const now = Date.now();
        items.forEach((item, index) => {
            const kind = this.variant === 'featured' && index === 0 ? 'featured' : this._itemKind();
            this._list.add_child(this._buildItem(item, now, kind));
        });
    }

    /** Un unico temporizador aunque se recarguen los feeds. */
    _startRotation() {
        if (this._rotating)
            return;
        this._rotating = true;
        this.addInterval(ROTATE_SECONDS, () => {
            this._rotateIndex = nextIndex(this._rotateIndex, this._items.length);
            this._showRotating();
            return true;
        });
    }

    _showRotating() {
        this._list.destroy_all_children();
        const item = this._items[this._rotateIndex];
        if (item)
            this._list.add_child(this._buildItem(item, Date.now(), 'featured'));
    }

    /** @returns {ItemKind} */
    _itemKind() {
        return ITEM_KIND_BY_VARIANT[this.variant] ?? 'list';
    }

    /**
     * @param {import('../core/rssParser.js').FeedItem} item
     * @param {number} now
     * @param {ItemKind} kind
     * @returns {St.Button}
     */
    _buildItem(item, now, kind) {
        const isCompact = kind === 'compact';
        const box = makeBox(!isCompact, {x_expand: true});
        if (kind === 'list' || kind === 'featured') {
            const meta = [item.source, item.timestamp ? formatAge(item.timestamp, now) : ''].filter(Boolean).join(' · ');
            box.add_child(new St.Label({text: meta, style_class: 'wm-rss-meta'}));
        }
        const isFeatured = kind === 'featured';
        const title = new St.Label({
            text: item.title,
            style_class: isFeatured ? 'wm-rss-item-title wm-rss-featured' : 'wm-rss-item-title',
            x_expand: true,
        });
        if (isFeatured) {
            // La noticia destacada ocupa varias lineas en lugar de cortarse.
            title.clutter_text.line_wrap = true;
        }
        title.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        box.add_child(title);
        if (isCompact && item.timestamp) {
            box.add_child(new St.Label({text: formatAge(item.timestamp, now), style_class: 'wm-rss-meta wm-rss-age',
                y_align: Clutter.ActorAlign.CENTER}));
        }

        const button = new St.Button({
            style_class: 'wm-rss-item',
            child: box,
            x_expand: true,
            x_align: Clutter.ActorAlign.FILL,
            reactive: Boolean(item.link),
            can_focus: Boolean(item.link),
        });
        button.connect('clicked', () => this.services.launcher.openUri(item.link));
        return button;
    }

    /**
     * @param {string} message
     */
    _showMessage(message) {
        this._list.destroy_all_children();
        this._list.add_child(new St.Label({text: message, style_class: 'wm-rss-meta'}));
    }
}
