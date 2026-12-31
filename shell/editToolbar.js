/**
 * Barra que aparece en modo edicion con deshacer, rehacer y terminar.
 */

import St from 'gi://St';

import {_} from '../core/i18n.js';
import {makeBox} from './compat.js';

/**
 * @param {object} params
 * @param {import('../core/layoutHistory.js').LayoutHistory} params.history
 * @param {() => void} params.onDone
 * @returns {St.BoxLayout}
 */
export function buildEditToolbar({history, onDone}) {
    const toolbar = makeBox(false, {style_class: 'wm-edit-toolbar', reactive: true});
    const addButton = (label, onClicked) => {
        const button = new St.Button({style_class: 'wm-edit-toolbar-button', label});
        button.connect('clicked', onClicked);
        toolbar.add_child(button);
        return button;
    };
    const undoButton = addButton(_('Deshacer'), () => history.undo());
    const redoButton = addButton(_('Rehacer'), () => history.redo());
    addButton(_('Terminar'), onDone);

    const sync = () => {
        for (const [button, enabled] of [[undoButton, history.canUndo], [redoButton, history.canRedo]]) {
            button.reactive = enabled;
            button.opacity = enabled ? 255 : 110;
        }
    };
    sync();
    const unsubscribe = history.subscribe(sync);
    toolbar.connect('destroy', unsubscribe);
    return toolbar;
}
