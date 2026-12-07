import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    buildMenuStyle, buildPanelBoxStyle, buildPanelStyle, effectivePanelOpacity,
    isTouchingPanel, readMenuTheme, readPanelOptions,
} from '../core/shellStyles.js';

const PANEL_SETTINGS = {
    'topbar-style': 'floating', 'topbar-color': '#102030', 'topbar-opacity': 0.2,
    'topbar-dynamic-opacity': true, 'topbar-window-opacity': 0.9, 'topbar-height': 0,
    'topbar-margin': 6, 'topbar-radius': 12, 'topbar-border-width': 1,
    'topbar-border-color': '#ffffff', 'topbar-border-opacity': 0.5, 'topbar-shadow': true,
};

/**
 * @param {object} values
 * @returns {object} Doble de Gio.Settings.
 */
function fakeSettings(values) {
    const read = key => {
        if (!(key in values))
            throw new Error(`Clave no esperada: ${key}`);
        return values[key];
    };
    return {get_string: read, get_int: read, get_double: read, get_boolean: read};
}

describe('barra superior', () => {
    it('lee las opciones y corrige valores no validos', () => {
        const options = readPanelOptions(fakeSettings({...PANEL_SETTINGS, 'topbar-style': 'raro', 'topbar-color': 'red'}));
        assert.equal(options.style, 'docked');
        assert.equal(options.color, '#000000');
    });

    it('genera el estilo en bloque con borde y sombra', () => {
        const options = readPanelOptions(fakeSettings(PANEL_SETTINGS));
        assert.equal(buildPanelStyle(options),
            'background-color: rgba(16, 32, 48, 0.2); border-radius: 12px; ' +
            'border: 1px solid rgba(255, 255, 255, 0.5); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);');
        assert.equal(buildPanelBoxStyle(options), 'padding: 6px 6px 0 6px;');
    });

    it('en modo pegado no aplica radio, borde ni relleno', () => {
        const options = readPanelOptions(fakeSettings({...PANEL_SETTINGS, 'topbar-style': 'docked', 'topbar-height': 30}));
        assert.equal(buildPanelStyle(options), 'background-color: rgba(16, 32, 48, 0.2); height: 30px;');
        assert.equal(buildPanelBoxStyle(options), '');
    });

    it('sin grosor de borde no lo dibuja', () => {
        const options = readPanelOptions(fakeSettings({...PANEL_SETTINGS, 'topbar-border-width': 0, 'topbar-shadow': false}));
        assert.equal(buildPanelStyle(options), 'background-color: rgba(16, 32, 48, 0.2); border-radius: 12px;');
    });

    it('cambia la opacidad solo con transparencia dinamica y una ventana tocando', () => {
        const options = readPanelOptions(fakeSettings(PANEL_SETTINGS));
        assert.equal(effectivePanelOpacity(options, false), 0.2);
        assert.equal(effectivePanelOpacity(options, true), 0.9);
        assert.equal(effectivePanelOpacity({...options, dynamicOpacity: false}, true), 0.2);
        assert.match(buildPanelStyle(options, true), /rgba\(16, 32, 48, 0\.9\)/);
    });

    it('detecta ventanas pegadas a la barra con tolerancia', () => {
        assert.equal(isTouchingPanel({y: 32}, 32), true);
        assert.equal(isTouchingPanel({y: 36}, 32), true);
        assert.equal(isTouchingPanel({y: 37}, 32), false);
        assert.equal(isTouchingPanel({y: 100}, 32, 0), false);
    });
});

describe('menu de aplicaciones', () => {
    it('genera el estilo del menu', () => {
        const theme = readMenuTheme(fakeSettings({
            'appmenu-background-color': '#000000', 'appmenu-opacity': 0.5,
            'appmenu-foreground-color': 'mal', 'appmenu-radius': 16,
        }));
        assert.equal(theme.foregroundColor, '#ffffff');
        assert.equal(buildMenuStyle(theme), 'background-color: rgba(0, 0, 0, 0.5); color: #ffffff; border-radius: 16px;');
    });
});
