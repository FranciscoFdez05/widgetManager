/**
 * Marco de un widget en el escritorio: tarjeta con el tema aplicado y, en
 * modo edicion, una capa que permite arrastrar, redimensionar y abrir el
 * menu de acciones (modelo, tarjeta, tamano, alinear u ordenar, eliminar).
 *
 * El marco no conoce la rejilla: informa del resultado en pixeles al
 * controlador inyectado y es este quien decide la posicion final (una celda
 * en modo rejilla o el pixel exacto en modo libre).
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {PLACEMENT_MODES} from '../core/freePlacement.js';
import {_, N_} from '../core/i18n.js';
import {RESIZE_HANDLES, resizeRect} from '../core/resizeGeometry.js';
import {buildCardStyle} from '../core/theme.js';
import {CARD_STYLES} from '../core/widgetCatalog.js';
import {setPointerCursor} from './compat.js';

/**
 * Colocacion de cada tirador dentro del marco. Los de los lados ocupan todo
 * el borde (menos las esquinas, por el margen del CSS) y los de las esquinas
 * van encima, asi que siempre hay algo que agarrar en todo el contorno.
 */
const HANDLE_ALIGN = Object.freeze({
    n: [Clutter.ActorAlign.FILL, Clutter.ActorAlign.START],
    s: [Clutter.ActorAlign.FILL, Clutter.ActorAlign.END],
    e: [Clutter.ActorAlign.END, Clutter.ActorAlign.FILL],
    w: [Clutter.ActorAlign.START, Clutter.ActorAlign.FILL],
    ne: [Clutter.ActorAlign.END, Clutter.ActorAlign.START],
    nw: [Clutter.ActorAlign.START, Clutter.ActorAlign.START],
    se: [Clutter.ActorAlign.END, Clutter.ActorAlign.END],
    sw: [Clutter.ActorAlign.START, Clutter.ActorAlign.END],
});
const SIDE_HANDLES = Object.freeze(['n', 's', 'e', 'w']);

/**
 * Acciones del menu de edicion. `kind` y los parametros los interpreta el
 * controlador (ver DesktopController.onAction).
 */
const SIZE_SECTION = Object.freeze({
    title: N_('Tamano'),
    items: [
        [N_('Pequeno (2x2)'), {kind: 'size', preset: 'small'}],
        [N_('Mediano (4x2)'), {kind: 'size', preset: 'medium'}],
        [N_('Grande (4x4)'), {kind: 'size', preset: 'large'}],
        [N_('Ancho (6x2)'), {kind: 'size', preset: 'wide'}],
        [N_('Alto (2x4)'), {kind: 'size', preset: 'tall'}],
        [N_('Muy grande (6x4)'), {kind: 'size', preset: 'xlarge'}],
    ],
});

/** Secciones que solo tienen sentido con la rejilla. */
const GRID_SECTIONS = Object.freeze([
    {
        title: N_('Alinear fila con este'),
        items: [
            [N_('Arriba'), {kind: 'align', axis: 'row', mode: 'start'}],
            [N_('Centro'), {kind: 'align', axis: 'row', mode: 'center'}],
            [N_('Abajo'), {kind: 'align', axis: 'row', mode: 'end'}],
            [N_('Igualar altura'), {kind: 'equalize', axis: 'row'}],
        ],
    },
    {
        title: N_('Alinear columna con este'),
        items: [
            [N_('Izquierda'), {kind: 'align', axis: 'column', mode: 'start'}],
            [N_('Centro'), {kind: 'align', axis: 'column', mode: 'center'}],
            [N_('Derecha'), {kind: 'align', axis: 'column', mode: 'end'}],
            [N_('Igualar anchura'), {kind: 'equalize', axis: 'column'}],
        ],
    },
]);

/** Secciones que solo tienen sentido en modo libre, donde hay solapes. */
const FREE_SECTIONS = Object.freeze([
    {
        title: N_('Orden'),
        items: [
            [N_('Traer al frente'), {kind: 'front'}],
            [N_('Enviar al fondo'), {kind: 'back'}],
        ],
    },
]);

/**
 * @typedef {object} FrameController
 * @property {(id: string, x: number, y: number) => void} onMoveEnd
 * @property {(id: string, rect: {x: number, y: number, width: number, height: number}) => void} onResizeEnd
 * @property {(id: string, mode: 'move' | 'resize') => void} onDragUpdate - Durante el arrastre, con el marco ya actualizado.
 * @property {(id: string, action: object) => void} onAction
 * @property {(id: string) => void} onSelect - Al pulsar el widget en modo edicion.
 */

export const WidgetFrame = GObject.registerClass(
class WidgetFrame extends St.Widget {
    /**
     * @param {object} params
     * @param {string} params.widgetId
     * @param {Clutter.Actor} params.content - Actor del widget.
     * @param {import('../core/theme.js').Theme} params.theme
     * @param {{width: number, height: number}} params.minPixelSize
     * @param {FrameController} params.controller
     * @param {(() => void) | null} [params.onActivate] - Accion al pulsar la tarjeta.
     * @param {ReadonlyArray<{id: string, name: string}>} [params.variants] - Modelos del tipo.
     * @param {string} [params.variant] - Modelo actual.
     * @param {string} [params.cardStyle] - Estilo de tarjeta actual.
     * @param {string} [params.placementMode] - `grid` o `free`.
     * @param {Array<[number, string]>} [params.monitors] - Otros monitores a los que se puede mover.
     */
    _init({
        widgetId, content, theme, minPixelSize, controller, onActivate = null,
        variants = [], variant = '', cardStyle = 'card', placementMode = PLACEMENT_MODES.GRID,
        monitors = [],
    }) {
        super._init({
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            style_class: 'wm-frame',
        });
        this.widgetId = widgetId;
        this._controller = controller;
        this._minPixelSize = minPixelSize;
        this._variants = variants;
        this._variant = variant;
        this._cardStyle = cardStyle;
        this._placementMode = placementMode;
        this._monitors = monitors;
        this._drag = null;
        this._grab = null;
        this._dragHandlerIds = [];
        this._menu = null;
        this._menuManager = null;
        this._pendingActionId = 0;
        this._cursor = null;
        this._handles = [];

        this._card = new St.Bin({
            style_class: 'wm-card',
            style: buildCardStyle(theme, cardStyle),
            child: content,
            x_expand: true,
            y_expand: true,
            clip_to_allocation: true,
            reactive: Boolean(onActivate),
            track_hover: Boolean(onActivate),
        });
        this.add_child(this._card);
        if (onActivate)
            this._connectActivation(onActivate);

        this._shield = this._buildEditShield();
        this._shield.hide();
        this.add_child(this._shield);

        this.connect('destroy', () => this._onDestroy());
    }

    /**
     * Clic completo (pulsar y soltar sobre la tarjeta con el boton
     * principal). Los botones internos del widget detienen el evento, asi que
     * pulsar un control no dispara tambien la accion de la tarjeta.
     *
     * @param {() => void} onActivate
     */
    _connectActivation(onActivate) {
        this._card.add_style_class_name('wm-clickable');
        let pressed = false;
        this._card.connect('button-press-event', (_actor, event) => {
            pressed = event.get_button() === Clutter.BUTTON_PRIMARY;
            return pressed ? Clutter.EVENT_STOP : Clutter.EVENT_PROPAGATE;
        });
        this._card.connect('button-release-event', (_actor, event) => {
            const isClick = pressed && event.get_button() === Clutter.BUTTON_PRIMARY;
            pressed = false;
            if (!isClick)
                return Clutter.EVENT_PROPAGATE;
            onActivate();
            return Clutter.EVENT_STOP;
        });
        this._card.connect('leave-event', () => {
            pressed = false;
            return Clutter.EVENT_PROPAGATE;
        });
    }

    /**
     * @param {boolean} enabled
     */
    setEditMode(enabled) {
        this._shield.visible = enabled;
        if (!enabled) {
            this._menu?.close();
            // Al ocultar la capa bajo el puntero no llega ningun leave-event.
            this._resetCursor();
        }
    }

    /**
     * @param {boolean} selected - True si el teclado actua sobre este widget.
     */
    setSelected(selected) {
        if (selected)
            this._shield.add_style_class_name('wm-edit-selected');
        else
            this._shield.remove_style_class_name('wm-edit-selected');
    }

    /**
     * Capa transparente que, en modo edicion, intercepta los clics para
     * que los botones del widget no reaccionen mientras se recoloca.
     *
     * @returns {St.Widget}
     */
    _buildEditShield() {
        const shield = new St.Widget({
            style_class: 'wm-edit-shield',
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            x_expand: true,
            y_expand: true,
        });
        shield.connect('button-press-event', (_actor, event) => this._onPress('move', null, event));
        shield.connect('motion-event', (_actor, event) => this._onHover(event));
        shield.connect('leave-event', (_actor, event) => this._onHoverLeave(shield, event));

        // Los tiradores van antes que el boton de opciones para que este
        // quede encima en la esquina superior derecha. Las esquinas van
        // despues de los lados y por eso quedan por encima de ellos.
        this._handles = Object.keys(RESIZE_HANDLES).map(name => [name, this._buildResizeHandle(name)]);
        for (const [, handle] of this._handles)
            shield.add_child(handle);

        this._menuButton = new St.Button({
            style_class: 'wm-edit-button',
            child: new St.Icon({icon_name: 'view-more-symbolic', icon_size: 16}),
            accessible_name: _(N_('Opciones del widget')),
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.END,
            y_align: Clutter.ActorAlign.START,
        });
        this._menuButton.connect('clicked', () => this._toggleMenu());
        shield.add_child(this._menuButton);
        return shield;
    }

    /**
     * Zona sensible de un borde o esquina con su marca visible centrada.
     *
     * @param {keyof RESIZE_HANDLES} name
     * @returns {St.Widget}
     */
    _buildResizeHandle(name) {
        const [xAlign, yAlign] = HANDLE_ALIGN[name];
        const isSide = SIDE_HANDLES.includes(name);
        const handle = new St.Widget({
            style_class: `wm-resize-handle ${isSide ? 'wm-resize-side' : 'wm-resize-corner'} wm-resize-${name}`,
            layout_manager: new Clutter.BinLayout(),
            reactive: true,
            x_expand: true,
            y_expand: true,
            x_align: xAlign,
            y_align: yAlign,
        });
        handle.add_child(new St.Widget({
            style_class: `wm-resize-knob wm-resize-knob-${name}`,
            x_expand: true,
            y_expand: true,
            x_align: Clutter.ActorAlign.CENTER,
            y_align: Clutter.ActorAlign.CENTER,
        }));
        handle.connect('button-press-event', (_actor, event) => this._onPress('resize', name, event));
        return handle;
    }

    /**
     * Pone el cursor del tirador que hay bajo el puntero. Se calcula por
     * coordenadas y no con enter/leave de cada tirador porque esos eventos
     * burbujean entre actores anidados de forma distinta segun la version.
     *
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    _onHover(event) {
        if (this._drag)
            return Clutter.EVENT_PROPAGATE;
        const [stageX, stageY] = event.get_coords();
        const [ok, x, y] = this.transform_stage_point(stageX, stageY);
        if (ok)
            this._setCursor(this._cursorAt(x, y));
        return Clutter.EVENT_PROPAGATE;
    }

    /**
     * @param {St.Widget} shield
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    _onHoverLeave(shield, event) {
        const related = event.get_related();
        // Pasar a un hijo (un tirador) tambien genera leave en la capa.
        if (!this._drag && !(related && shield.contains(related)))
            this._resetCursor();
        return Clutter.EVENT_PROPAGATE;
    }

    /**
     * @param {number} x - En coordenadas del marco.
     * @param {number} y
     * @returns {string} Tirador bajo el punto, `default` sobre el boton de opciones o `move`.
     */
    _cursorAt(x, y) {
        const inside = actor => x >= actor.x && x < actor.x + actor.width &&
            y >= actor.y && y < actor.y + actor.height;
        if (inside(this._menuButton))
            return 'default';
        // De arriba abajo en el apilado: las esquinas antes que los lados.
        const hit = [...this._handles].reverse().find(([, handle]) => inside(handle));
        return hit ? hit[0] : 'move';
    }

    /**
     * @param {string} name - Tirador, `move` o `default`.
     */
    _setCursor(name) {
        // Evita llamar a Mutter en cada evento de movimiento.
        if (name === this._cursor)
            return;
        this._cursor = name;
        setPointerCursor(name);
    }

    /**
     * Devuelve el cursor normal solo si este marco lo habia cambiado, para
     * no pisar el cursor de otra cosa (por ejemplo, el borde de una ventana)
     * cada vez que se crea o se oculta un marco.
     */
    _resetCursor() {
        if (this._cursor === null)
            return;
        this._cursor = null;
        setPointerCursor('default');
    }

    /**
     * @param {'move' | 'resize'} mode
     * @param {keyof RESIZE_HANDLES | null} handle - Tirador pulsado al redimensionar.
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    _onPress(mode, handle, event) {
        if (event.get_button() !== Clutter.BUTTON_PRIMARY || this._drag)
            return Clutter.EVENT_PROPAGATE;

        this._controller.onSelect(this.widgetId);
        const [x, y] = event.get_coords();
        this._drag = {
            mode,
            edges: handle ? RESIZE_HANDLES[handle] : null,
            startX: x,
            startY: y,
            originX: this.x,
            originY: this.y,
            originWidth: this.width,
            originHeight: this.height,
        };
        // Sin grab, al mover rapido el puntero sale del actor y se pierden
        // los eventos de movimiento y de soltar.
        this._grab = global.stage.grab(this);
        this._dragHandlerIds = [
            this.connect('motion-event', (_actor, motionEvent) => this._onMotion(motionEvent)),
            this.connect('button-release-event', () => this._onRelease()),
        ];
        this.get_parent()?.set_child_above_sibling(this, null);
        this.add_style_pseudo_class('dragging');
        return Clutter.EVENT_STOP;
    }

    /**
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    _onMotion(event) {
        if (!this._drag)
            return Clutter.EVENT_PROPAGATE;

        const [x, y] = event.get_coords();
        const dx = x - this._drag.startX;
        const dy = y - this._drag.startY;
        if (this._drag.mode === 'move') {
            this.set_position(Math.round(this._drag.originX + dx), Math.round(this._drag.originY + dy));
        } else {
            const {originX, originY, originWidth, originHeight, edges} = this._drag;
            const rect = resizeRect({x: originX, y: originY, width: originWidth, height: originHeight},
                edges, dx, dy, this._minPixelSize);
            this.set_position(rect.x, rect.y);
            this.set_size(rect.width, rect.height);
        }
        this._controller.onDragUpdate(this.widgetId, this._drag.mode);
        return Clutter.EVENT_STOP;
    }

    /** @returns {boolean} */
    _onRelease() {
        if (!this._drag)
            return Clutter.EVENT_PROPAGATE;

        const {mode} = this._drag;
        this._endDrag();
        if (mode === 'move')
            this._controller.onMoveEnd(this.widgetId, this.x, this.y);
        else
            this._controller.onResizeEnd(this.widgetId, {x: this.x, y: this.y, width: this.width, height: this.height});
        return Clutter.EVENT_STOP;
    }

    _endDrag() {
        this._dragHandlerIds.forEach(handlerId => this.disconnect(handlerId));
        this._dragHandlerIds = [];
        this._grab?.dismiss();
        this._grab = null;
        this._drag = null;
        this.remove_style_pseudo_class('dragging');
        // Tras soltar, el puntero puede estar fuera del marco y no llegaria
        // ningun leave-event que lo restaure.
        this._resetCursor();
    }

    _toggleMenu() {
        if (!this._menu)
            this._buildMenu();
        this._menu.toggle();
    }

    _buildMenu() {
        this._menu = new PopupMenu.PopupMenu(this._menuButton, 0.5, St.Side.TOP);
        Main.uiGroup.add_child(this._menu.actor);
        this._menu.actor.hide();
        this._menuManager = new PopupMenu.PopupMenuManager(this._menuButton);
        this._menuManager.addMenu(this._menu);

        for (const section of this._menuSections()) {
            const subMenu = new PopupMenu.PopupSubMenuMenuItem(_(section.title));
            for (const [label, action, selected] of section.items) {
                const item = subMenu.menu.addAction(_(label), () => this._dispatchAction(action));
                if (selected)
                    item.setOrnament(PopupMenu.Ornament.DOT);
            }
            this._menu.addMenuItem(subMenu);
        }
        this._menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this._menu.addAction(_(N_('Duplicar')), () => this._dispatchAction({kind: 'duplicate'}));
        this._menu.addAction(_(N_('Eliminar widget')), () => this._dispatchAction({kind: 'remove'}));
    }

    /**
     * Secciones del menu segun el widget y el modo de colocacion. El tercer
     * elemento de cada entrada marca la opcion activa.
     *
     * @returns {Array<{title: string, items: Array<[string, object, boolean?]>}>}
     */
    _menuSections() {
        const sections = [];
        if (this._variants.length > 1) {
            sections.push({
                title: N_('Modelo'),
                items: this._variants.map(({id, name}) =>
                    [name, {kind: 'variant', value: id}, id === this._variant]),
            });
        }
        sections.push({
            title: N_('Tarjeta'),
            items: CARD_STYLES.map(([value, label]) =>
                [label, {kind: 'cardStyle', value}, value === this._cardStyle]),
        });
        sections.push(SIZE_SECTION);
        const isFree = this._placementMode === PLACEMENT_MODES.FREE;
        sections.push(...(isFree ? FREE_SECTIONS : GRID_SECTIONS));
        if (this._monitors.length > 0) {
            sections.push({
                title: N_('Mover a otro monitor'),
                items: this._monitors.map(([index, name]) => [name, {kind: 'monitor', value: index}]),
            });
        }
        return sections;
    }

    /**
     * Ejecuta la accion fuera del manejador de activacion del menu: la
     * accion cambia la disposicion y puede destruir este marco (y su menu)
     * mientras el menu todavia esta procesando el clic.
     *
     * @param {object} action
     */
    _dispatchAction(action) {
        if (this._pendingActionId)
            GLib.source_remove(this._pendingActionId);
        this._pendingActionId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._pendingActionId = 0;
            this._controller.onAction(this.widgetId, action);
            return GLib.SOURCE_REMOVE;
        });
    }

    _onDestroy() {
        if (this._pendingActionId) {
            GLib.source_remove(this._pendingActionId);
            this._pendingActionId = 0;
        }
        if (this._drag)
            this._endDrag();
        else
            this._resetCursor();
        // El menu vive en Main.uiGroup, fuera de este arbol de actores, y
        // no se destruye solo con el marco.
        this._menu?.destroy();
        this._menu = null;
        this._menuManager = null;
    }
});
