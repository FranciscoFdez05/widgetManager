/**
 * Widget multimedia: muestra lo que suena en cualquier reproductor MPRIS
 * (Spotify, Firefox, Chromium, Rhythmbox, VLC...) y permite pausar,
 * reanudar y cambiar de pista. Pulsar la tarjeta trae el reproductor al frente.
 *
 * Modelos: completo (caratula a la izquierda), compacto (sin caratula, una
 * sola fila) y caratula (caratula grande arriba y controles debajo).
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Graphene from 'gi://Graphene';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {choosePlayer, formatTrackTime} from '../core/mediaModel.js';
import {makeBox} from '../shell/compat.js';
import {MprisClient} from '../shell/mprisClient.js';
import {BaseWidget} from './baseWidget.js';

const POSITION_POLL_SECONDS = 1;
const ART_RATIO = 0.78; // Proporcion de la altura de la tarjeta que ocupa la caratula.
const COVER_ART_RATIO = 0.5; // En el modelo caratula, proporcion de la altura.
const FALLBACK_ART_ICON = 'audio-x-generic-symbolic';

export class MediaWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const isCompact = this.variant === 'compact';
        const isCover = this.variant === 'cover';
        const root = makeBox(isCover, {style_class: 'wm-media', x_expand: true, y_expand: true});

        if (!isCompact) {
            const artRatio = isCover ? COVER_ART_RATIO : ART_RATIO;
            this._art = new St.Icon({
                style_class: 'wm-media-art',
                icon_name: FALLBACK_ART_ICON,
                icon_size: Math.max(48, Math.round(this.size.height * artRatio) - 16),
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            });
            root.add_child(this._art);
        }

        const info = makeBox(true, {style_class: 'wm-media-info', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        this._title = this._ellipsizedLabel('wm-media-title');
        this._artist = this._ellipsizedLabel('wm-media-artist');
        this._artist.style = `color: ${this.theme.accentColor};`;
        if (isCover) {
            this._title.clutter_text.line_alignment = Pango.Alignment.CENTER;
            this._artist.clutter_text.line_alignment = Pango.Alignment.CENTER;
        }
        info.add_child(this._title);
        info.add_child(this._artist);

        this._controls = makeBox(false, {style_class: 'wm-media-controls', x_align: Clutter.ActorAlign.CENTER});
        this._previousButton = this._controlButton('media-skip-backward-symbolic', 'Anterior', 'Previous');
        this._playButton = this._controlButton('media-playback-start-symbolic', 'Reproducir o pausar', 'PlayPause');
        this._nextButton = this._controlButton('media-skip-forward-symbolic', 'Siguiente', 'Next');

        root.add_child(info);
        if (isCompact) {
            // En una sola fila los controles van a la derecha del titulo.
            this._controls.y_align = Clutter.ActorAlign.CENTER;
            root.add_child(this._controls);
        } else {
            info.add_child(this._controls);
            if (this.config.showProgress)
                info.add_child(this._buildProgress());
        }
        return root;
    }

    /**
     * @param {string} styleClass
     * @returns {St.Label}
     */
    _ellipsizedLabel(styleClass) {
        const label = new St.Label({style_class: styleClass, x_expand: true});
        label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        return label;
    }

    /**
     * @param {string} iconName
     * @param {string} accessibleName
     * @param {'PlayPause' | 'Next' | 'Previous'} command
     * @returns {St.Button}
     */
    _controlButton(iconName, accessibleName, command) {
        const button = new St.Button({
            style_class: 'wm-icon-button wm-media-button',
            child: new St.Icon({icon_name: iconName, icon_size: 20}),
            accessible_name: accessibleName,
            can_focus: true,
        });
        button.connect('clicked', () => {
            if (this._busName)
                this._client.send(this._busName, command);
        });
        this._controls.add_child(button);
        return button;
    }

    /** @returns {St.BoxLayout} */
    _buildProgress() {
        const box = makeBox(true, {x_expand: true});
        const track = new St.Widget({style_class: 'wm-bar-track', layout_manager: new Clutter.BinLayout(), x_expand: true});
        this._progressFill = new St.Widget({
            style_class: 'wm-bar-fill',
            style: `background-color: ${this.theme.accentColor};`,
            x_expand: true,
            y_expand: true,
            pivot_point: new Graphene.Point({x: 0, y: 0.5}),
            scale_x: 0,
        });
        track.add_child(this._progressFill);

        const times = makeBox(false, {x_expand: true});
        this._elapsed = new St.Label({style_class: 'wm-media-time', x_expand: true});
        this._duration = new St.Label({style_class: 'wm-media-time'});
        times.add_child(this._elapsed);
        times.add_child(this._duration);

        box.add_child(track);
        box.add_child(times);
        return box;
    }

    start() {
        this._busName = null;
        this._artUrl = null;
        this._client = new MprisClient(() => this._refresh());
        this._client.start();
        this._refresh();
        this.addInterval(POSITION_POLL_SECONDS, () => {
            this._updatePosition();
            return true;
        });
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    activate() {
        if (this._busName)
            this._client.raise(this._busName);
    }

    _refresh() {
        if (this.destroyed)
            return;
        this._busName = choosePlayer(this._client.listPlayers(), this.config.preferredPlayers ?? '');
        const state = this._busName ? this._client.getState(this._busName) : null;
        if (!state) {
            this._showIdle();
            return;
        }

        this._state = state;
        this._title.text = state.track.title || state.identity;
        this._artist.text = state.track.artist || state.identity;
        this._controls.show();
        this._previousButton.reactive = state.canPrevious;
        this._nextButton.reactive = state.canNext;
        this._playButton.reactive = state.canPlayPause;
        this._playButton.child.icon_name = state.status === 'Playing'
            ? 'media-playback-pause-symbolic'
            : 'media-playback-start-symbolic';
        if (this._duration)
            this._duration.text = state.track.lengthUs ? formatTrackTime(state.track.lengthUs) : '';
        this._loadArt(state.track.artUrl);
        this._updatePosition();
    }

    _showIdle() {
        this._state = null;
        this._title.text = 'Sin reproduccion';
        this._artist.text = 'Abre un reproductor de musica';
        this._controls.hide();
        this._setProgress(0, 0);
        this._loadArt('');
    }

    _updatePosition() {
        const state = this._state;
        if (!state || !this._progressFill || !state.track.lengthUs)
            return;
        // Solo se consulta mientras suena: en pausa la posicion no cambia.
        if (state.status !== 'Playing' && this._lastPosition !== undefined)
            return;
        const busName = this._busName;
        this.runTask(async () => {
            const position = await this._client.getPosition(busName);
            if (!this.destroyed && busName === this._busName) {
                this._lastPosition = position;
                this._setProgress(position, state.track.lengthUs);
            }
        }, () => this._setProgress(0, state.track.lengthUs));
    }

    /**
     * @param {number} positionUs
     * @param {number} lengthUs
     */
    _setProgress(positionUs, lengthUs) {
        if (!this._progressFill)
            return;
        this._progressFill.scale_x = lengthUs > 0 ? Math.min(positionUs / lengthUs, 1) : 0;
        this._elapsed.text = lengthUs > 0 ? formatTrackTime(positionUs) : '';
        if (lengthUs === 0)
            this._duration.text = '';
    }

    /**
     * Las caratulas locales (file://) se cargan directamente; las remotas
     * (Spotify, navegadores) se descargan por el cliente HTTP compartido
     * para no depender de que gvfs tenga soporte http.
     *
     * @param {string} artUrl
     */
    _loadArt(artUrl) {
        if (!this._art || artUrl === this._artUrl)
            return;
        this._artUrl = artUrl;

        if (artUrl.startsWith('file://')) {
            this._setArt(new Gio.FileIcon({file: Gio.File.new_for_uri(artUrl)}));
        } else if (/^https?:\/\//i.test(artUrl)) {
            this.runTask(async () => {
                const bytes = await this.services.http.getBytes(artUrl, {cancellable: this.cancellable});
                if (!this.destroyed && this._artUrl === artUrl)
                    this._setArt(Gio.BytesIcon.new(bytes));
            }, () => this._setArt(null));
        } else {
            this._setArt(null);
        }
    }

    /**
     * @param {Gio.Icon | null} gicon
     */
    _setArt(gicon) {
        if (!this._art)
            return;
        if (gicon) {
            this._art.gicon = gicon;
            this._art.remove_style_class_name('wm-media-art-empty');
        } else {
            this._art.icon_name = FALLBACK_ART_ICON;
            this._art.add_style_class_name('wm-media-art-empty');
        }
    }

    destroy() {
        this._client?.destroy();
        this._client = null;
        super.destroy();
    }
}
