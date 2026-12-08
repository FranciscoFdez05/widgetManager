/**
 * Widget de notas rapidas con tres modelos: nota (texto tal cual), lista
 * (cada linea como un punto) y destacada (texto grande y centrado).
 *
 * El texto se edita en un dialogo modal y no directamente sobre el
 * escritorio: los actores de la capa de fondo no reciben el foco de teclado
 * de forma fiable mientras hay ventanas enfocadas, y el dialogo modal si lo
 * garantiza en X11 y Wayland.
 */

import Clutter from 'gi://Clutter';
import Pango from 'gi://Pango';
import St from 'gi://St';

import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {makeBox} from '../shell/compat.js';
import {BaseWidget} from './baseWidget.js';

const EMPTY_PLACEHOLDER = 'Pulsa para escribir';
const MAX_NOTE_LENGTH = 10000;
const LIST_BULLET = '\u2022';

/**
 * Convierte cada linea no vacia en un punto de lista.
 *
 * @param {string} text
 * @returns {string}
 */
function toBulletList(text) {
    return text.split('\n')
        .map(line => line.trim())
        .filter(Boolean)
        .map(line => `${LIST_BULLET} ${line}`)
        .join('\n');
}

export class NotesWidget extends BaseWidget {
    /** @returns {St.BoxLayout} */
    buildContent() {
        const box = makeBox(true, {style_class: 'wm-notes', x_expand: true, y_expand: true});

        const header = makeBox(false, {x_expand: true});
        header.add_child(new St.Label({
            text: 'NOTAS',
            style_class: 'wm-notes-title',
            style: `color: ${this.theme.accentColor};`,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        const editButton = new St.Button({
            style_class: 'wm-icon-button',
            child: new St.Icon({icon_name: 'document-edit-symbolic', icon_size: 14}),
            accessible_name: 'Editar nota',
        });
        editButton.connect('clicked', () => this._openEditor());
        header.add_child(editButton);

        const isHighlight = this.variant === 'highlight';
        this._textLabel = new St.Label({
            style_class: isHighlight ? 'wm-notes-text wm-notes-highlight' : 'wm-notes-text',
            x_expand: true,
            y_expand: true,
            x_align: isHighlight ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL,
            y_align: isHighlight ? Clutter.ActorAlign.CENTER : Clutter.ActorAlign.FILL,
        });
        this._textLabel.clutter_text.line_wrap = true;
        this._textLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        if (isHighlight)
            this._textLabel.clutter_text.line_alignment = Pango.Alignment.CENTER;

        const footer = new St.Label({style_class: 'wm-notes-footer'});
        this._footer = footer;

        box.add_child(header);
        box.add_child(this._textLabel);
        box.add_child(footer);
        this._showText(this.config.text ?? '');
        return box;
    }

    /** @returns {boolean} */
    get activatable() {
        return true;
    }

    /** Pulsar cualquier parte de la nota abre el editor, igual que el lapiz. */
    activate() {
        this._openEditor();
    }

    /**
     * @param {string} text
     */
    _showText(text) {
        const shown = this.variant === 'list' ? toBulletList(text) : text;
        this._textLabel.text = shown || EMPTY_PLACEHOLDER;
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        this._footer.text = `${words} palabras`;
    }

    _openEditor() {
        const dialog = new ModalDialog.ModalDialog({styleClass: 'wm-notes-dialog'});
        const entry = new St.Entry({
            text: this.config.text ?? '',
            style_class: 'wm-notes-entry',
            can_focus: true,
            x_expand: true,
        });
        const clutterText = entry.clutter_text;
        clutterText.single_line_mode = false;
        clutterText.line_wrap = true;
        clutterText.activatable = false;
        clutterText.max_length = MAX_NOTE_LENGTH;

        dialog.contentLayout.add_child(entry);
        dialog.setButtons([
            {label: 'Cancelar', action: () => dialog.close(), key: Clutter.KEY_Escape},
            {
                label: 'Guardar',
                action: () => {
                    this.saveConfig({text: entry.text});
                    dialog.close();
                },
            },
        ]);
        dialog.setInitialKeyFocus(clutterText);
        dialog.open();
    }
}
