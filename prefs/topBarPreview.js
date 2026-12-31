/**
 * Vista previa en vivo de la barra superior para la pagina de preferencias.
 *
 * Dibuja una pantalla en miniatura con widgets de GTK (iconos y texto
 * reales) y aplica por CSS el mismo estilo que la extension pone en GNOME
 * Shell, de modo que cada ajuste se ve al momento sin salir de la ventana.
 * La logica de que se muestra y como se calcula en core/panelPreview.js.
 */

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {_} from '../core/i18n.js';
import {
    PreviewItem, buildPreviewBarDeclarations, buildPreviewLayout, clockFormat,
    previewBarMargin, readPreviewContent,
} from '../core/panelPreview.js';
import {buildIslandStyle, readIslandOptions, readPanelOptions} from '../core/shellStyles.js';

const INTERFACE_SCHEMA_ID = 'org.gnome.desktop.interface';
const SCREEN_HEIGHT = 150;
const CLOCK_REFRESH_SECONDS = 1;

/** Ajustes de la extension que cambian la vista previa. */
const WATCHED_PREFIXES = ['topbar-', 'appmenu-enabled', 'appmenu-position', 'appmenu-icon', 'appmenu-label',
    'appmenu-show-icon'];

/** Iconos simbolicos de los elementos fijos de la barra. */
const ITEM_ICONS = Object.freeze({
    [PreviewItem.A11Y]: ['preferences-desktop-accessibility-symbolic'],
    [PreviewItem.QUICK_SETTINGS]: ['network-wired-symbolic', 'audio-volume-high-symbolic', 'system-shutdown-symbolic'],
});

/** Reglas fijas; la barra recibe ademas sus declaraciones dinamicas. */
const STATIC_CSS = `
.wm-tb-screen {
    background-image: linear-gradient(135deg, #2c001e 0%, #77216f 55%, #e95420 120%);
    border-radius: 10px;
}
.wm-tb-bar, .wm-tb-bar label, .wm-tb-bar image { color: #ffffff; }
.wm-tb-bar label { font-size: 9pt; font-weight: 600; }
.wm-tb-item { padding: 0 8px; }
.wm-tb-pill { background-color: #ffffff; border-radius: 99px; min-width: 22px; min-height: 6px; }
.wm-tb-dot { background-color: rgba(255, 255, 255, 0.6); border-radius: 99px; min-width: 6px; min-height: 6px; }
.wm-tb-window {
    background-color: #fafafa;
    border-radius: 0;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.4);
}
.wm-tb-window-title { background-color: #ebebeb; min-height: 22px; }
.wm-tb-window-title label { color: #3d3d3d; font-size: 8pt; font-weight: 600; }
`;

export class TopBarPreview {
    /**
     * @param {Gio.Settings} settings - Ajustes de la extension.
     */
    constructor(settings) {
        this._settings = settings;
        this.interfaceSettings = loadInterfaceSettings();
        this._windowShown = false;
        this._handlerIds = [];
        this._interfaceHandlerId = 0;
        this._clockSourceId = 0;
        this._clockLabels = [];
        this._islandItems = new Set();
        this._cssProvider = new Gtk.CssProvider();

        this.widget = this._buildScreen();
        this.windowToggle = this._buildWindowToggle();
        this._connectSignals();
        this._refresh();
    }

    /** @returns {Gtk.Widget} */
    _buildScreen() {
        this._bar = new Gtk.CenterBox({css_classes: ['wm-tb-bar'], valign: Gtk.Align.START});
        this._boxes = {
            left: new Gtk.Box({spacing: 2, valign: Gtk.Align.CENTER}),
            center: new Gtk.Box({spacing: 2, valign: Gtk.Align.CENTER}),
            right: new Gtk.Box({spacing: 2, valign: Gtk.Align.CENTER}),
        };
        this._bar.set_start_widget(this._boxes.left);
        this._bar.set_center_widget(this._boxes.center);
        this._bar.set_end_widget(this._boxes.right);

        this._window = this._buildMockWindow();
        const content = new Gtk.Box({orientation: Gtk.Orientation.VERTICAL, hexpand: true, vexpand: true});
        content.append(this._bar);
        content.append(this._window);

        const screen = new Gtk.Box({
            css_classes: ['wm-tb-screen'],
            height_request: SCREEN_HEIGHT,
            overflow: Gtk.Overflow.HIDDEN,
            margin_bottom: 6,
        });
        screen.append(content);
        return screen;
    }

    /** @returns {Gtk.Widget} Ventana ficticia maximizada bajo la barra. */
    _buildMockWindow() {
        const titleBar = new Gtk.CenterBox({css_classes: ['wm-tb-window-title']});
        titleBar.set_center_widget(new Gtk.Label({label: _('Ventana maximizada')}));
        const window = new Gtk.Box({
            orientation: Gtk.Orientation.VERTICAL,
            css_classes: ['wm-tb-window'],
            vexpand: true,
            visible: false,
        });
        window.append(titleBar);
        return window;
    }

    /** @returns {Gtk.ToggleButton} Boton para simular una ventana que toca la barra. */
    _buildWindowToggle() {
        const toggle = new Gtk.ToggleButton({
            icon_name: 'view-fullscreen-symbolic',
            tooltip_text: _('Simular una ventana maximizada (para ver la transparencia dinamica)'),
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        toggle.connect('toggled', () => {
            this._windowShown = toggle.active;
            this._refresh();
        });
        return toggle;
    }

    _connectSignals() {
        this._handlerIds.push(this._settings.connect('changed', (_settings, key) => {
            if (WATCHED_PREFIXES.some(prefix => key.startsWith(prefix)))
                this._refresh();
        }));
        if (this.interfaceSettings)
            this._interfaceHandlerId = this.interfaceSettings.connect('changed', () => this._refresh());

        // El proveedor es global a la pantalla: se anade al mostrarse y se
        // quita al destruirse para no dejar reglas colgando.
        this.widget.connect('realize', () => {
            Gtk.StyleContext.add_provider_for_display(this.widget.get_display(), this._cssProvider,
                Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION);
        });
        this.widget.connect('unrealize', () => {
            Gtk.StyleContext.remove_provider_for_display(this.widget.get_display(), this._cssProvider);
        });
        this.widget.connect('destroy', () => this._disconnect());

        this._clockSourceId = GLib.timeout_add_seconds(GLib.PRIORITY_LOW, CLOCK_REFRESH_SECONDS, () => {
            this._updateClockLabels();
            return GLib.SOURCE_CONTINUE;
        });
    }

    _disconnect() {
        this._handlerIds.forEach(id => this._settings.disconnect(id));
        this._handlerIds = [];
        if (this._interfaceHandlerId) {
            this.interfaceSettings.disconnect(this._interfaceHandlerId);
            this._interfaceHandlerId = 0;
        }
        if (this._clockSourceId) {
            GLib.source_remove(this._clockSourceId);
            this._clockSourceId = 0;
        }
    }

    _refresh() {
        const customized = this._settings.get_boolean('topbar-enabled');
        const options = customized ? readPanelOptions(this._settings) : null;
        const windowTouching = this._windowShown;

        // Las islas, como en la shell, solo se aplican con la barra personalizada.
        const islands = customized ? readIslandOptions(this._settings) : null;
        this._islandItems = islands?.items ?? new Set();
        const islandCss = islands ? `.wm-tb-island { ${buildIslandStyle(islands)} }` : '';
        this._cssProvider.load_from_string(
            `${STATIC_CSS}\n.wm-tb-bar { ${buildPreviewBarDeclarations(options, windowTouching)} }\n${islandCss}`);

        const margin = previewBarMargin(options);
        this._bar.margin_top = margin;
        this._bar.margin_start = margin;
        this._bar.margin_end = margin;
        this._window.visible = this._windowShown;

        this._fillBoxes(buildPreviewLayout(readPreviewContent(this._settings)));
    }

    /**
     * @param {import('../core/panelPreview.js').PreviewLayout} layout
     */
    _fillBoxes(layout) {
        this._clockLabels = [];
        for (const [position, items] of Object.entries(layout)) {
            const box = this._boxes[position];
            for (let child = box.get_first_child(); child; child = box.get_first_child())
                box.remove(child);
            for (const item of items)
                box.append(this._buildItem(item));
        }
        this._updateClockLabels();
    }

    /**
     * @param {string} item - Valor de PreviewItem.
     * @returns {Gtk.Widget}
     */
    _buildItem(item) {
        const cssClasses = this._islandItems.has(item) ? ['wm-tb-item', 'wm-tb-island'] : ['wm-tb-item'];
        const box = new Gtk.Box({spacing: 8, css_classes: cssClasses, valign: Gtk.Align.CENTER});
        switch (item) {
        case PreviewItem.ACTIVITIES:
            box.spacing = 4;
            box.append(new Gtk.Box({css_classes: ['wm-tb-pill'], valign: Gtk.Align.CENTER}));
            box.append(new Gtk.Box({css_classes: ['wm-tb-dot'], valign: Gtk.Align.CENTER}));
            box.tooltip_text = _('Actividades / espacios de trabajo');
            break;
        case PreviewItem.CLOCK: {
            const label = new Gtk.Label();
            this._clockLabels.push(label);
            box.append(label);
            box.tooltip_text = _('Reloj');
            break;
        }
        case PreviewItem.KEYBOARD:
            box.append(new Gtk.Label({label: 'es'}));
            box.tooltip_text = _('Distribucion de teclado');
            break;
        case PreviewItem.APP_MENU:
            this._fillAppMenuItem(box);
            break;
        default:
            for (const iconName of ITEM_ICONS[item] ?? [])
                box.append(new Gtk.Image({icon_name: iconName, pixel_size: 14}));
            box.tooltip_text = item === PreviewItem.A11Y ? _('Accesibilidad') : _('Ajustes rapidos');
        }
        return box;
    }

    /**
     * @param {Gtk.Box} box
     */
    _fillAppMenuItem(box) {
        box.tooltip_text = _('Menu de aplicaciones');
        if (this._settings.get_boolean('appmenu-show-icon'))
            box.append(new Gtk.Image({gicon: appMenuIcon(this._settings.get_string('appmenu-icon')), pixel_size: 14}));
        const label = this._settings.get_string('appmenu-label');
        if (label)
            box.append(new Gtk.Label({label}));
    }

    _updateClockLabels() {
        if (this._clockLabels.length === 0)
            return;
        const text = GLib.DateTime.new_now_local().format(clockFormat(this._clockOptions()))?.trim() ?? '';
        for (const label of this._clockLabels)
            label.label = text;
    }

    /** @returns {{weekday: boolean, date: boolean, seconds: boolean, hour24: boolean}} */
    _clockOptions() {
        const iface = this.interfaceSettings;
        return {
            weekday: iface?.get_boolean('clock-show-weekday') ?? false,
            date: iface?.get_boolean('clock-show-date') ?? true,
            seconds: iface?.get_boolean('clock-show-seconds') ?? false,
            hour24: iface ? iface.get_string('clock-format') !== '12h' : true,
        };
    }
}

/**
 * Ajustes del reloj del sistema. Pueden faltar en sesiones que no son
 * GNOME; en ese caso la vista previa usa valores por defecto.
 *
 * @returns {Gio.Settings | null}
 */
export function loadInterfaceSettings() {
    const schema = Gio.SettingsSchemaSource.get_default()?.lookup(INTERFACE_SCHEMA_ID, true);
    return schema ? new Gio.Settings({settings_schema: schema}) : null;
}

/**
 * @param {string} value - Nombre de icono del tema o ruta absoluta a una imagen.
 * @returns {Gio.Icon}
 */
function appMenuIcon(value) {
    if (value.startsWith('/'))
        return Gio.FileIcon.new(Gio.File.new_for_path(value));
    return Gio.ThemedIcon.new_with_default_fallbacks(value || 'view-app-grid-symbolic');
}
