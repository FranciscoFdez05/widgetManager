/**
 * Marco de fotos que rota las imagenes de una carpeta. Modelos: rellenar
 * (recorta lo que sobra), completa, polaroid, con titulo y con marco.
 *
 * Las fotos se cargan con St.Icon, que las decodifica en segundo plano y ya
 * reducidas: como fondo CSS se cargarian enteras en el hilo de la shell.
 */

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';

import {_} from '../core/i18n.js';
import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

Gio._promisify(Gio.File.prototype, 'enumerate_children_async');
Gio._promisify(Gio.FileEnumerator.prototype, 'next_files_async');

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif', 'image/heif']);
const MAX_PHOTOS = 2000;
const BATCH_SIZE = 200;
const MIN_INTERVAL_SECONDS = 5;
// Relleno de .wm-card y de los estilos de cada modelo en stylesheet.css.
const CARD_PADDING = {x: 32, y: 28};
const EXTRA_PADDING = {polaroid: {x: 16, y: 8}, framed: {x: 12, y: 12}};
const CAPTION_HEIGHT = 24;
const CAPTION_VARIANTS = new Set(['polaroid', 'caption']);

/**
 * @param {string} path
 * @param {Gio.Cancellable} cancellable
 * @returns {Promise<{width: number, height: number} | null>} Null si no se puede saber.
 */
async function readImageSize(path, cancellable) {
    try {
        // Import dinamico: si una version de GNOME deja de incluir
        // GdkPixbuf, la foto se ve sin recortar pero la extension carga.
        const {default: GdkPixbuf} = await import('gi://GdkPixbuf');
        return await new Promise((resolve, reject) => {
            GdkPixbuf.Pixbuf.get_file_info_async(path, cancellable, (_source, result) => {
                try {
                    const [format, width, height] = GdkPixbuf.Pixbuf.get_file_info_finish(result);
                    resolve(format && width > 0 && height > 0 ? {width, height} : null);
                } catch (error) {
                    reject(error);
                }
            });
        });
    } catch {
        return null;
    }
}

export class PhotosWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const hasCaption = CAPTION_VARIANTS.has(this.variant);
        const extra = EXTRA_PADDING[this.variant] ?? {x: 0, y: 0};
        this._area = {
            width: Math.max(1, this.size.width - CARD_PADDING.x - extra.x),
            height: Math.max(1, this.size.height - CARD_PADDING.y - extra.y - (hasCaption ? CAPTION_HEIGHT : 0)),
        };
        const root = makeBox(true, {
            style_class: `wm-photo-${this.variant}`,
            style: this.variant === 'framed' ? `background-color: ${this.theme.accentColor};` : '',
            x_expand: true,
            y_expand: true,
        });
        // Sin gestor de disposicion: la foto puede ser mayor que el marco y
        // se coloca a mano para recortar por igual a ambos lados.
        this._frame = new St.Widget({clip_to_allocation: true, layout_manager: new Clutter.FixedLayout()});
        this._frame.set_size(this._area.width, this._area.height);
        this._icon = new St.Icon({icon_size: 1});
        this._message = new St.Label({style_class: 'wm-body'});
        this._message.clutter_text.line_wrap = true;
        this._message.set_width(this._area.width);
        this._frame.add_child(this._icon);
        this._frame.add_child(this._message);
        root.add_child(this._frame);
        if (hasCaption) {
            this._caption = new St.Label({style_class: 'wm-photo-caption', x_expand: true});
            this._caption.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            root.add_child(this._caption);
        }
        return root;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Pulsar pasa a la foto siguiente. */
    activate() {
        this._showNext();
    }

    start() {
        this._paths = [];
        this._position = -1;
        this.runTask(async () => {
            this._paths = await this._listPhotos();
            if (this.destroyed)
                return;
            if (this._paths.length === 0) {
                this._message.text = _('No hay fotos en la carpeta');
                return;
            }
            this._showNext();
            const seconds = Math.max(MIN_INTERVAL_SECONDS, Number(this.config.intervalSeconds) || 0);
            this.addInterval(seconds, () => {
                this._showNext();
                return true;
            });
        }, error => {
            this._message.text = _`No se pudo abrir la carpeta: ${error.message}`;
        });
    }

    /** @returns {Promise<Array<string>>} Rutas, ya barajadas si se ha pedido. */
    async _listPhotos() {
        const folder = (this.config.folder ?? '').trim().replace(/^~(?=\/|$)/, GLib.get_home_dir()) ||
            GLib.get_user_special_dir(GLib.UserDirectory.DIRECTORY_PICTURES) || GLib.get_home_dir();
        const directory = Gio.File.new_for_path(folder);
        const enumerator = await directory.enumerate_children_async('standard::name,standard::content-type',
            Gio.FileQueryInfoFlags.NONE, GLib.PRIORITY_LOW, this.cancellable);
        const paths = [];
        while (paths.length < MAX_PHOTOS) {
            const batch = await enumerator.next_files_async(BATCH_SIZE, GLib.PRIORITY_LOW, this.cancellable);
            if (batch.length === 0)
                break;
            for (const info of batch) {
                if (IMAGE_TYPES.has(info.get_content_type()))
                    paths.push(directory.get_child(info.get_name()).get_path());
            }
        }
        enumerator.close_async(GLib.PRIORITY_LOW, null, null);
        return this.config.shuffle ? shuffle(paths) : paths.sort((a, b) => a.localeCompare(b));
    }

    _showNext() {
        if (!this._paths?.length)
            return;
        this._position = (this._position + 1) % this._paths.length;
        const position = this._position;
        const path = this._paths[position];
        this.runTask(async () => {
            const size = await readImageSize(path, this.cancellable) ?? this._area;
            // Si mientras tanto se ha pasado a otra, esta ya no interesa.
            if (this.destroyed || position !== this._position)
                return;
            this._place(path, size);
        }, error => console.warn(`[widget-manager] Marco de fotos: ${error.message}`));
    }

    /**
     * @param {string} path
     * @param {{width: number, height: number}} size - Tamano original de la foto.
     */
    _place(path, size) {
        const ratios = [this._area.width / size.width, this._area.height / size.height];
        const scale = this.variant === 'contain' ? Math.min(...ratios) : Math.max(...ratios);
        // St.Icon encaja la foto en un cuadrado de lado icon_size.
        const side = Math.max(1, Math.round(Math.max(size.width, size.height) * scale));
        const scaleFactor = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        this._icon.icon_size = Math.max(1, Math.round(side / scaleFactor));
        this._icon.gicon = new Gio.FileIcon({file: Gio.File.new_for_path(path)});
        this._icon.set_position(
            Math.round((this._area.width - side) / 2), Math.round((this._area.height - side) / 2));
        if (this._caption)
            this._caption.text = GLib.path_get_basename(path).replace(/\.[^.]+$/, '');
    }
}

/**
 * @template T
 * @param {Array<T>} items
 * @returns {Array<T>} Copia en orden aleatorio (Fisher-Yates).
 */
function shuffle(items) {
    const result = [...items];
    for (let index = result.length - 1; index > 0; index--) {
        const other = Math.floor(Math.random() * (index + 1));
        [result[index], result[other]] = [result[other], result[index]];
    }
    return result;
}
