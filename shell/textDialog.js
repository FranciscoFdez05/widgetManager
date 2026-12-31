/**
 * Dialogo modal para editar un texto de varias lineas (notas y tareas).
 */

import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';

import {_} from '../core/i18n.js';
import {makeBox} from './compat.js';

const MAX_TEXT_LENGTH = 10000;

/**
 * @param {object} params
 * @param {string} params.text - Texto inicial.
 * @param {string} [params.hint] - Ayuda sobre el cuadro de texto.
 * @param {(text: string) => void} params.onSave
 */
export function openTextDialog({text, hint = '', onSave}) {
    const dialog = new ModalDialog.ModalDialog({styleClass: 'wm-notes-dialog'});
    const entry = new St.Entry({
        text,
        style_class: 'wm-notes-entry',
        can_focus: true,
        x_expand: true,
    });
    const clutterText = entry.clutter_text;
    clutterText.single_line_mode = false;
    clutterText.line_wrap = true;
    clutterText.activatable = false;
    clutterText.max_length = MAX_TEXT_LENGTH;

    const content = makeBox(true, {x_expand: true});
    if (hint)
        content.add_child(new St.Label({text: hint, style_class: 'wm-soft'}));
    content.add_child(entry);
    dialog.contentLayout.add_child(content);
    dialog.setButtons([
        {label: _('Cancelar'), action: () => dialog.close(), key: Clutter.KEY_Escape},
        {
            label: _('Guardar'),
            action: () => {
                onSave(entry.text);
                dialog.close();
            },
        },
    ]);
    dialog.setInitialKeyFocus(clutterText);
    dialog.open();
}
