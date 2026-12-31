/**
 * Capa de widgets de un monitor (DesktopManager crea una por pantalla).
 *
 * Crea un actor en el grupo de fondo de la shell (encima del fondo de
 * pantalla y debajo de todas las ventanas), calcula la rejilla del monitor y
 * mantiene sincronizados los marcos con la disposicion guardada.
 *
 * Hay dos modos de colocacion (clave `placement-mode`): rejilla, donde los
 * widgets ocupan celdas y no se solapan, y libre, donde cada widget guarda
 * su rectangulo en pixeles (`entry.free`) y puede solaparse con otros. Cada
 * widget conserva las dos posiciones, asi que cambiar de modo no pierde nada.
 */

import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import {clampFreeRect, PLACEMENT_MODES, resolveFreeRect, resolvePlacementMode} from '../core/freePlacement.js';
import {applyWidgetAction, moveWidget, nudgeWidget, setFreeRect, setGridRect} from '../core/layoutActions.js';
import {clampRect, GridGeometry, SIZE_PRESETS} from '../core/gridEngine.js';
import {_} from '../core/i18n.js';
import {updateWidget} from '../core/layoutModel.js';
import {mergeTheme, readTheme} from '../core/theme.js';
import {getWidgetType} from '../core/widgetCatalog.js';
import {DragPreview} from './dragPreview.js';
import {buildEditToolbar} from './editToolbar.js';
import {GridOverlay} from './gridOverlay.js';
import {WidgetFrame} from './widgetFrame.js';

/** Claves cuyo cambio obliga a recalcular la rejilla. */
const GEOMETRY_KEYS = new Set(['cell-size', 'cell-gap', 'grid-margin']);
/** Claves cuyo cambio obliga a redibujar los widgets. */
const RENDER_KEYS = new Set([
    'theme-mode', 'card-color', 'card-opacity', 'foreground-color', 'accent-color',
    'corner-radius', 'font-family', 'clock-24h', 'calendar-first-day',
]);
const MOVE_ANIMATION_MS = 180;
const TOOLBAR_MARGIN = 24;
/** Pixeles por pulsacion al mover o redimensionar en modo libre. */
const FREE_STEP = 10;
const ARROW_STEPS = new Map([
    [Clutter.KEY_Left, [-1, 0]],
    [Clutter.KEY_Right, [1, 0]],
    [Clutter.KEY_Up, [0, -1]],
    [Clutter.KEY_Down, [0, 1]],
]);

export class DesktopController {
    /**
     * @param {object} params
     * @param {object} params.settings - Gio.Settings de la extension.
     * @param {import('../core/monitorStore.js').MonitorStore} params.store - Widgets de este monitor.
     * @param {import('../core/layoutHistory.js').LayoutHistory} params.history
     * @param {import('./interfaceTheme.js').InterfaceTheme} params.interfaceTheme
     * @param {number} params.monitorIndex
     * @param {boolean} params.isMain - Publica el tamano de la rejilla y muestra la barra de edicion.
     * @param {() => Array<[number, string]>} params.getMonitorTargets
     * @param {(id: string, monitor: number) => void} params.moveToMonitor
     * @param {(context: object) => import('../widgets/baseWidget.js').BaseWidget} params.createWidget
     * @param {import('../widgets/baseWidget.js').WidgetServices} params.services
     */
    constructor({
        settings, store, history, interfaceTheme, createWidget, services,
        monitorIndex, isMain, getMonitorTargets, moveToMonitor,
    }) {
        this._settings = settings;
        this._history = history;
        this._interfaceTheme = interfaceTheme;
        this._isMain = isMain;
        this._getMonitorTargets = getMonitorTargets;
        this._moveToMonitor = moveToMonitor;
        this._toolbar = null;
        // Widget sobre el que actua el teclado en modo edicion.
        this._selectedId = null;
        this._store = store;
        this._createWidget = createWidget;
        this._services = services;
        /** @type {Map<string, {frame: WidgetFrame, widget: object, signature: string}>} */
        this._frames = new Map();
        this._geometry = null;
        // Datos de entrada de la ultima rejilla calculada: si no cambian, no
        // hay que destruir y recrear los widgets.
        this._geometryKey = null;
        this._rebuildId = 0;
        this._monitorIndex = monitorIndex;
        this._unsubscribeEvents = null;
        this._signalIds = [];
        // Disposicion leida al empezar un arrastre: la vista previa la
        // consulta en cada movimiento y leerla de GSettings cada vez es caro.
        this._dragLayout = null;
    }

    enable() {
        this._layer = new St.Widget({name: 'widgetManagerLayer', reactive: false});
        this._overlay = new GridOverlay();
        this._layer.add_child(this._overlay);
        this._preview = new DragPreview();
        this._layer.add_child(this._preview);
        if (this._isMain) {
            this._toolbar = buildEditToolbar({
                history: this._history,
                onDone: () => this._settings.set_boolean('edit-mode', false),
            });
            this._layer.add_child(this._toolbar);
        }
        // El foco lo tiene la capa y no el marco: los marcos se recrean con
        // cada cambio y lo perderian a mitad de una serie de pulsaciones.
        this._layer.connect('key-press-event', (_actor, event) => this._onKeyPress(event));
        // API privada: es la unica capa entre el fondo y las ventanas. Si
        // GNOME la cambia, este es el unico punto que hay que adaptar.
        Main.layoutManager._backgroundGroup.add_child(this._layer);

        this._connect(this._settings, 'changed', (_settings, key) => this._onSettingChanged(key));
        this._layoutHandlerId = this._store.connectChanged(() => this._syncFrames());
        // workareas-changed salta tambien al crear o quitar workspaces
        // dinamicos y suele llegar en rafagas junto a monitors-changed: se
        // agrupan en un idle y _rebuild() descarta los que no cambian nada.
        this._connect(Main.layoutManager, 'monitors-changed', () => this._scheduleRebuild());
        this._connect(global.display, 'workareas-changed', () => this._scheduleRebuild());
        this._unsubscribeEvents = this._services.systemEvents.subscribe({
            onResume: () => this._forEachWidget(widget => widget.refresh()),
            onNetworkRestored: () => this._forEachWidget(widget => {
                if (widget.usesNetwork)
                    widget.refresh();
            }),
            onFullscreenChanged: () => this._applyPause(),
        });

        this._rebuild();
    }

    destroy() {
        for (const [object, handlerId] of this._signalIds)
            object.disconnect(handlerId);
        this._signalIds = [];
        this._unsubscribeEvents?.();
        this._unsubscribeEvents = null;
        if (this._rebuildId) {
            GLib.source_remove(this._rebuildId);
            this._rebuildId = 0;
        }
        if (this._layoutHandlerId) {
            this._store.disconnect(this._layoutHandlerId);
            this._layoutHandlerId = 0;
        }
        this._destroyAllFrames();
        this._layer?.destroy();
        this._layer = null;
        this._overlay = null;
        this._preview = null;
        this._toolbar = null;
        this._dragLayout = null;
        this._geometryKey = null;
    }

    /** @returns {{cols: number, rows: number} | null} */
    get gridSize() {
        return this._geometry && {cols: this._geometry.cols, rows: this._geometry.rows};
    }

    /** @returns {import('../core/layoutModel.js').Layout} Widgets de este monitor. */
    loadLayout() {
        return this._store.load();
    }

    /** Redibuja los widgets, por ejemplo al cambiar el estilo de GNOME. */
    redraw() {
        this._destroyAllFrames();
        this._syncFrames();
    }

    /**
     * @param {GObject.Object} object
     * @param {string} signal
     * @param {Function} callback
     */
    _connect(object, signal, callback) {
        this._signalIds.push([object, object.connect(signal, callback)]);
    }

    /**
     * @param {string} key
     */
    _onSettingChanged(key) {
        if (GEOMETRY_KEYS.has(key)) {
            this._rebuild();
        } else if (RENDER_KEYS.has(key)) {
            this.redraw();
        } else if (key === 'placement-mode') {
            // El menu de edicion y la posicion de cada marco dependen del modo.
            this.redraw();
            this._applyEditMode();
        } else if (key === 'edit-mode' || key === 'show-grid') {
            this._applyEditMode();
        }
    }

    _scheduleRebuild() {
        if (this._rebuildId)
            return;
        this._rebuildId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
            this._rebuildId = 0;
            this._rebuild();
            return GLib.SOURCE_REMOVE;
        });
    }

    /**
     * Recalcula la rejilla de este monitor y redibuja todo, salvo
     * que el monitor, el area de trabajo y los ajustes de la rejilla sean
     * los mismos: recrear los widgets sin motivo les hace perder su estado
     * (historial de la grafica, posicion del multimedia) y parpadear.
     */
    _rebuild() {
        // Al desconectar una pantalla el gestor destruye este controlador
        // en un idle; hasta entonces no hay nada que calcular.
        const monitor = Main.layoutManager.monitors[this._monitorIndex];
        if (!monitor)
            return;

        const workArea = Main.layoutManager.getWorkAreaForMonitor(monitor.index);
        const margin = this._settings.get_int('grid-margin');
        const geometryKey = JSON.stringify([
            monitor.index, monitor.x, monitor.y, monitor.width, monitor.height,
            workArea.x, workArea.y, workArea.width, workArea.height, margin,
            this._settings.get_int('cell-size'), this._settings.get_int('cell-gap'),
        ]);
        if (geometryKey === this._geometryKey) {
            // Al recrear el fondo la shell puede insertar actores encima.
            Main.layoutManager._backgroundGroup.set_child_above_sibling(this._layer, null);
            return;
        }
        this._geometryKey = geometryKey;
        this._layer.set_position(monitor.x, monitor.y);
        this._layer.set_size(monitor.width, monitor.height);
        this._overlay.set_size(monitor.width, monitor.height);

        this._geometry = new GridGeometry({
            originX: workArea.x - monitor.x + margin,
            originY: workArea.y - monitor.y + margin,
            width: Math.max(0, workArea.width - 2 * margin),
            height: Math.max(0, workArea.height - 2 * margin),
            cellSize: this._settings.get_int('cell-size'),
            gap: this._settings.get_int('cell-gap'),
            fill: true,
        });
        this._publishGridSize();
        this._overlay.setGeometry(this._geometry);

        // Al recrear el fondo (cambio de monitores) la shell inserta actores
        // nuevos en el grupo; se recoloca la capa arriba por si acaso.
        Main.layoutManager._backgroundGroup.set_child_above_sibling(this._layer, null);

        this._destroyAllFrames();
        this._syncFrames();
        this._applyEditMode();
    }

    /** @returns {'grid' | 'free'} */
    _placementMode() {
        return resolvePlacementMode(this._settings.get_string('placement-mode'));
    }

    /** @returns {boolean} */
    _isFree() {
        return this._placementMode() === PLACEMENT_MODES.FREE;
    }

    /**
     * Guarda columnas y filas para que preferencias pueda colocar widgets
     * nuevos y aplicar acciones globales sin acceso a la shell.
     */
    _publishGridSize() {
        if (!this._isMain)
            return;
        if (this._settings.get_int('grid-columns') !== this._geometry.cols)
            this._settings.set_int('grid-columns', this._geometry.cols);
        if (this._settings.get_int('grid-rows') !== this._geometry.rows)
            this._settings.set_int('grid-rows', this._geometry.rows);
    }

    /**
     * Reconcilia los marcos con la disposicion: recoloca los que solo se han
     * movido y recrea los que han cambiado de configuracion o estilo.
     */
    _syncFrames() {
        if (!this._geometry)
            return;

        const layout = this._store.load();
        const theme = readTheme(this._settings, this._interfaceTheme.read());
        const liveIds = new Set();

        layout.widgets.forEach(entry => {
            liveIds.add(entry.id);
            const signature = JSON.stringify([entry.type, entry.config, entry.style, entry.variant, entry.cardStyle]);
            const existing = this._frames.get(entry.id);
            if (existing && existing.signature === signature && this._sameSize(existing.frame, entry)) {
                this._placeFrame(existing.frame, entry, true);
                return;
            }
            if (existing)
                this._destroyFrame(entry.id);
            this._createFrame(entry, theme, signature);
        });

        for (const id of [...this._frames.keys()]) {
            if (!liveIds.has(id))
                this._destroyFrame(id);
        }
        this._restackFrames(layout);
    }

    /**
     * Apila los marcos en el orden de la lista (el ultimo, encima). En modo
     * libre es lo que decide que widget tapa a cual; la rejilla de fondo
     * queda siempre debajo porque es el primer hijo.
     *
     * @param {object} layout
     */
    _restackFrames(layout) {
        for (const entry of layout.widgets) {
            const record = this._frames.get(entry.id);
            if (record)
                this._layer.set_child_above_sibling(record.frame, null);
        }
        if (this._toolbar)
            this._layer.set_child_above_sibling(this._toolbar, null);
    }

    /**
     * Los widgets escalan su contenido al crearse, asi que un cambio de
     * tamano obliga a recrearlos.
     *
     * @param {WidgetFrame} frame
     * @param {object} entry
     * @returns {boolean}
     */
    _sameSize(frame, entry) {
        const rect = this._frameRect(entry);
        return frame.targetWidth === rect.width && frame.targetHeight === rect.height;
    }

    /**
     * @param {object} entry
     * @returns {{width: number, height: number}} Tamano minimo del tipo en pixeles.
     */
    _minPixelSize(entry) {
        const minSize = getWidgetType(entry.type).minSize;
        return this._geometry.spanToPixels(minSize.w, minSize.h);
    }

    /**
     * Posicion (en coordenadas de la capa) y tamano del marco segun el modo.
     *
     * @param {object} entry
     * @returns {{x: number, y: number, width: number, height: number}}
     */
    _frameRect(entry) {
        if (this._isFree()) {
            const rect = resolveFreeRect(entry, this._geometry, this._minPixelSize(entry));
            return {...rect, x: this._geometry.originX + rect.x, y: this._geometry.originY + rect.y};
        }
        const cells = this._visibleRect(entry);
        return {
            ...this._geometry.cellToPixel(cells.col, cells.row),
            ...this._geometry.spanToPixels(cells.w, cells.h),
        };
    }

    /**
     * Rectangulo visible: la disposicion puede venir de un monitor mas
     * grande, asi que se ajusta a la rejilla actual sin modificar lo guardado.
     *
     * @param {object} entry
     * @returns {{col: number, row: number, w: number, h: number}}
     */
    _visibleRect(entry) {
        return clampRect(entry, this._geometry.cols, this._geometry.rows);
    }

    /**
     * @param {object} entry
     * @param {import('../core/theme.js').Theme} theme
     * @param {string} signature
     */
    _createFrame(entry, theme, signature) {
        const rect = this._frameRect(entry);
        const size = {width: rect.width, height: rect.height};
        const widgetTheme = mergeTheme(theme, entry.style);
        const widgetType = getWidgetType(entry.type);

        let widget;
        try {
            widget = this._createWidget({
                entry,
                theme: widgetTheme,
                settings: this._settings,
                size,
                saveConfig: patch => this._store.update(
                    layout => updateWidget(layout, entry.id, {config: patch})),
                services: this._services,
            });
        } catch (error) {
            // Un widget roto no debe impedir que se muestren los demas.
            console.error(`[widget-manager] No se pudo crear el widget ${entry.id}: ${error.message}`);
            return;
        }

        const frame = new WidgetFrame({
            widgetId: entry.id,
            content: widget.actor,
            theme: widgetTheme,
            minPixelSize: this._minPixelSize(entry),
            controller: this,
            onActivate: widget.activatable ? () => widget.activate() : null,
            variants: widgetType.variants,
            variant: entry.variant,
            cardStyle: entry.cardStyle,
            placementMode: this._placementMode(),
            monitors: this._getMonitorTargets(),
        });
        frame.setSelected(entry.id === this._selectedId);
        frame.targetWidth = size.width;
        frame.targetHeight = size.height;
        frame.set_size(size.width, size.height);
        this._placeFrame(frame, entry, false);
        frame.setEditMode(this._settings.get_boolean('edit-mode'));
        this._layer.add_child(frame);
        this._frames.set(entry.id, {frame, widget, signature});
        widget.start();
        widget.setPaused(this._isCovered());
    }

    /**
     * @returns {boolean} True si una ventana a pantalla completa tapa el
     *   monitor de los widgets y nadie puede verlos.
     */
    _isCovered() {
        return this._services.systemEvents.isMonitorInFullscreen(this._monitorIndex);
    }

    /** Pausa los ciclos de los widgets mientras estan tapados. */
    _applyPause() {
        const covered = this._isCovered();
        this._forEachWidget(widget => widget.setPaused(covered));
    }

    /**
     * Aplica `action` a cada widget por separado: un widget que falle no
     * debe impedir que se actualicen los demas.
     *
     * @param {(widget: import('../widgets/baseWidget.js').BaseWidget) => void} action
     */
    _forEachWidget(action) {
        for (const [id, {widget}] of [...this._frames]) {
            try {
                action(widget);
            } catch (error) {
                console.error(`[widget-manager] Widget ${id}: ${error.message}`);
            }
        }
    }

    /**
     * @param {WidgetFrame} frame
     * @param {object} entry
     * @param {boolean} animate
     */
    _placeFrame(frame, entry, animate) {
        const {x, y, width, height} = this._frameRect(entry);
        if (!animate) {
            frame.set_position(x, y);
            return;
        }
        frame.ease({
            x,
            y,
            width,
            height,
            duration: MOVE_ANIMATION_MS,
            mode: Clutter.AnimationMode.EASE_OUT_QUAD,
        });
    }

    /**
     * @param {string} id
     */
    _destroyFrame(id) {
        const record = this._frames.get(id);
        if (!record)
            return;
        this._frames.delete(id);
        // El marco puede destruirse a mitad de arrastre (cambio de ajustes o
        // de monitores) y entonces nunca llegaria el aviso de soltar.
        if (this._preview?.ownerId === id)
            this._endDragPreview();
        // destroy() del widget destruye su actor, que es hijo de la tarjeta;
        // despues se destruye el marco con lo que quede.
        record.widget.destroy();
        record.frame.destroy();
    }

    _destroyAllFrames() {
        for (const id of [...this._frames.keys()])
            this._destroyFrame(id);
    }

    _applyEditMode() {
        const editMode = this._settings.get_boolean('edit-mode');
        // En modo libre la rejilla no significa nada y solo despistaria.
        this._overlay.visible = editMode && !this._isFree() && this._settings.get_boolean('show-grid');
        for (const {frame} of this._frames.values())
            frame.setEditMode(editMode);
        if (this._toolbar) {
            this._toolbar.visible = editMode;
            this._placeToolbar();
        }
        if (!editMode) {
            this._select(null);
            if (global.stage.get_key_focus() === this._layer)
                global.stage.set_key_focus(null);
        }
    }

    /** Centra la barra de edicion en el borde inferior del area de trabajo. */
    _placeToolbar() {
        if (!this._geometry)
            return;
        const [, width] = this._toolbar.get_preferred_width(-1);
        const [, height] = this._toolbar.get_preferred_height(width);
        this._toolbar.set_position(
            Math.round(this._geometry.originX + (this._geometry.width - width) / 2),
            Math.round(this._geometry.originY + this._geometry.height - height - TOOLBAR_MARGIN));
    }

    /**
     * @param {string | null} id
     */
    _select(id) {
        this._selectedId = id;
        for (const [frameId, {frame}] of this._frames)
            frame.setSelected(frameId === id);
    }

    /**
     * Teclado del modo edicion. Solo llega aqui cuando el escritorio tiene
     * el foco (al pulsar un widget), asi que no roba teclas a las ventanas.
     *
     * @param {Clutter.Event} event
     * @returns {boolean}
     */
    _onKeyPress(event) {
        if (!this._settings.get_boolean('edit-mode'))
            return Clutter.EVENT_PROPAGATE;
        const symbol = event.get_key_symbol();
        const state = event.get_state();
        const hasShift = (state & Clutter.ModifierType.SHIFT_MASK) !== 0;

        if ((state & Clutter.ModifierType.CONTROL_MASK) !== 0)
            return this._onControlKey(symbol, hasShift);
        if (symbol === Clutter.KEY_Escape) {
            this._settings.set_boolean('edit-mode', false);
            return Clutter.EVENT_STOP;
        }
        if (!this._frames.has(this._selectedId))
            return Clutter.EVENT_PROPAGATE;
        if (symbol === Clutter.KEY_Delete) {
            this.onAction(this._selectedId, {kind: 'remove'});
            return Clutter.EVENT_STOP;
        }
        const step = ARROW_STEPS.get(symbol);
        if (!step)
            return Clutter.EVENT_PROPAGATE;
        this._nudge(step[0], step[1], hasShift);
        return Clutter.EVENT_STOP;
    }

    /**
     * @param {number} symbol
     * @param {boolean} hasShift
     * @returns {boolean}
     */
    _onControlKey(symbol, hasShift) {
        // Con mayusculas el simbolo llega como Z y no como z.
        if (symbol === Clutter.KEY_z || symbol === Clutter.KEY_Z) {
            if (hasShift)
                this._history.redo();
            else
                this._history.undo();
        } else if (symbol === Clutter.KEY_y || symbol === Clutter.KEY_Y) {
            this._history.redo();
        } else if ((symbol === Clutter.KEY_d || symbol === Clutter.KEY_D) && this._frames.has(this._selectedId)) {
            this.onAction(this._selectedId, {kind: 'duplicate'});
        } else {
            return Clutter.EVENT_PROPAGATE;
        }
        return Clutter.EVENT_STOP;
    }

    /**
     * @param {number} dx - -1, 0 o 1.
     * @param {number} dy
     * @param {boolean} resize
     */
    _nudge(dx, dy, resize) {
        const id = this._selectedId;
        if (!this._isFree()) {
            const {cols, rows} = this._geometry;
            this._commit(layout => nudgeWidget(layout, id, {dx, dy, resize}, cols, rows));
            return;
        }
        // Se parte de lo guardado y no del marco, que puede estar a mitad de
        // la animacion de la pulsacion anterior.
        const entry = this._store.load().widgets.find(widget => widget.id === id);
        if (!entry)
            return;
        const rect = this._frameRect(entry);
        this._commitFreeRect(id, resize
            ? {...rect, width: rect.width + dx * FREE_STEP, height: rect.height + dy * FREE_STEP}
            : {...rect, x: rect.x + dx * FREE_STEP, y: rect.y + dy * FREE_STEP});
    }

    /**
     * Ejecuta una transformacion y, si no cambia nada (por ejemplo, porque
     * no habia sitio), devuelve los marcos a su posicion guardada.
     *
     * @param {(layout: object) => object} transform
     * @returns {boolean} True si se guardo algun cambio.
     */
    _commit(transform) {
        let changed = false;
        try {
            changed = this._store.update(transform);
        } catch (error) {
            console.error(`[widget-manager] No se pudo aplicar el cambio: ${error.message}`);
        }
        if (!changed)
            this._syncFrames();
        return changed;
    }

    // --- FrameController -------------------------------------------------

    /**
     * Selecciona un widget y da el foco de teclado al escritorio.
     *
     * @param {string} id
     */
    onSelect(id) {
        this._select(id);
        this._layer.grab_key_focus();
    }

    /**
     * @param {string} id
     * @param {number} x
     * @param {number} y
     */
    onMoveEnd(id, x, y) {
        this._endDragPreview();
        if (this._isFree()) {
            const frame = this._frames.get(id)?.frame;
            if (frame)
                this._commitFreeRect(id, {x, y, width: frame.width, height: frame.height});
            return;
        }
        const cell = this._geometry.pixelToCell(x, y);
        const {cols, rows} = this._geometry;
        this._commit(layout => moveWidget(layout, id, cell, cols, rows));
    }

    /**
     * @param {string} id
     * @param {{x: number, y: number, width: number, height: number}} rect - En coordenadas de la capa.
     */
    onResizeEnd(id, rect) {
        this._endDragPreview();
        if (this._isFree()) {
            this._commitFreeRect(id, rect);
            return;
        }
        const cells = this._geometry.pixelRectToCells(rect);
        const {cols, rows} = this._geometry;
        this._commit(layout => setGridRect(layout, id, cells, cols, rows));
    }

    /**
     * Actualiza la silueta de donde quedara el widget al soltarlo. Usa las
     * mismas funciones que al confirmar, asi que lo que se ve es lo que hay.
     *
     * @param {string} id
     * @param {'move' | 'resize'} mode
     */
    onDragUpdate(id, mode) {
        const frame = this._frames.get(id)?.frame;
        if (!frame || !this._geometry)
            return;
        this._dragLayout ??= this._store.load();
        const rect = {x: frame.x, y: frame.y, width: frame.width, height: frame.height};
        const preview = this._isFree()
            ? this._freePreview(id, mode, rect)
            : this._gridPreview(id, mode, rect);
        if (preview)
            this._preview.showRect(id, preview.rect, preview.label, preview.valid);
        else
            this._preview.hideRect();
    }

    /**
     * @param {string} id
     * @param {'move' | 'resize'} mode
     * @param {{x: number, y: number, width: number, height: number}} rect
     * @returns {{rect: object, label: string, valid: boolean} | null}
     */
    _gridPreview(id, mode, rect) {
        const {cols, rows} = this._geometry;
        const layout = this._dragLayout;
        const cells = mode === 'move'
            ? this._geometry.pixelToCell(rect.x, rect.y)
            : this._geometry.pixelRectToCells(rect);
        const result = mode === 'move'
            ? moveWidget(layout, id, cells, cols, rows)
            : setGridRect(layout, id, cells, cols, rows);
        // Las acciones devuelven la misma disposicion cuando no cabe.
        const valid = result !== layout;
        const target = valid
            ? result.widgets.find(widget => widget.id === id)
            : this._invalidTarget(layout, id, cells, mode);
        if (!target)
            return null;
        return {
            rect: {...this._geometry.cellToPixel(target.col, target.row), ...this._geometry.spanToPixels(target.w, target.h)},
            label: mode === 'resize' ? `${target.w} x ${target.h}` : '',
            valid,
        };
    }

    /**
     * Rectangulo a marcar en rojo cuando no cabe: el que se intentaba ocupar.
     *
     * @param {object} layout
     * @param {string} id
     * @param {{col: number, row: number, w?: number, h?: number}} cells
     * @param {'move' | 'resize'} mode
     * @returns {{col: number, row: number, w: number, h: number} | null}
     */
    _invalidTarget(layout, id, cells, mode) {
        const entry = layout.widgets.find(widget => widget.id === id);
        if (!entry)
            return null;
        const size = mode === 'move' ? {w: entry.w, h: entry.h} : {w: cells.w, h: cells.h};
        return clampRect({col: cells.col, row: cells.row, ...size}, this._geometry.cols, this._geometry.rows);
    }

    /**
     * En modo libre no hay posiciones invalidas; solo se indica el tamano.
     *
     * @param {string} id
     * @param {'move' | 'resize'} mode
     * @param {{x: number, y: number, width: number, height: number}} rect
     * @returns {{rect: object, label: string, valid: boolean} | null}
     */
    _freePreview(id, mode, rect) {
        if (mode === 'move')
            return null;
        const entry = this._dragLayout.widgets.find(widget => widget.id === id);
        if (!entry)
            return null;
        const area = clampFreeRect({...rect, x: rect.x - this._geometry.originX, y: rect.y - this._geometry.originY},
            {width: this._geometry.width, height: this._geometry.height}, this._minPixelSize(entry));
        return {
            rect: {...area, x: area.x + this._geometry.originX, y: area.y + this._geometry.originY},
            label: `${area.width} x ${area.height}`,
            valid: true,
        };
    }

    _endDragPreview() {
        this._dragLayout = null;
        this._preview?.hideRect();
    }

    /**
     * @param {string} id
     * @param {object} action
     */
    onAction(id, action) {
        if (action.kind === 'monitor') {
            this._moveToMonitor(id, action.value);
            return;
        }
        // En modo libre los tamanos predefinidos se traducen a pixeles y se
        // conserva la esquina superior izquierda.
        if (this._isFree() && action.kind === 'size') {
            const frame = this._frames.get(id)?.frame;
            const preset = SIZE_PRESETS[action.preset];
            if (frame && preset)
                this._commitFreeRect(id, {x: frame.x, y: frame.y, ...this._geometry.spanToPixels(preset.w, preset.h)});
            return;
        }
        const {cols, rows} = this._geometry;
        const changed = this._commit(layout => applyWidgetAction(layout, id, action, cols, rows));
        if (!changed && action.kind === 'duplicate')
            Main.notify('Widget Manager', _('No queda sitio libre en la rejilla para ese widget'));
    }

    /**
     * Guarda un rectangulo del modo libre dado en coordenadas de la capa:
     * lo pasa a coordenadas de la zona y lo ajusta para que quepa.
     *
     * @param {string} id
     * @param {{x: number, y: number, width: number, height: number}} layerRect
     */
    _commitFreeRect(id, layerRect) {
        const entry = this._store.load().widgets.find(widget => widget.id === id);
        if (!entry)
            return;
        const rect = clampFreeRect({
            ...layerRect,
            x: layerRect.x - this._geometry.originX,
            y: layerRect.y - this._geometry.originY,
        }, {width: this._geometry.width, height: this._geometry.height}, this._minPixelSize(entry));
        this._commit(layout => setFreeRect(layout, id, rect));
    }
}
