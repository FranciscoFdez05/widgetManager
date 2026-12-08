import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    MAX_DOCK_MARGIN, buildDockStylesheet, isIconPath, isSafeCssUri, readDockOptions,
} from '../core/dockStyles.js';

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
    return {get_string: read, get_int: read};
}

describe('estilos del dock', () => {
    it('lee las opciones, recorta el margen y quita espacios del icono', () => {
        const options = readDockOptions(fakeSettings({'dock-margin': 500, 'dock-show-apps-icon': '  start-here  '}));
        assert.deepEqual(options, {margin: MAX_DOCK_MARGIN, showAppsIcon: 'start-here'});
        assert.equal(readDockOptions(fakeSettings({'dock-margin': -3, 'dock-show-apps-icon': ''})).margin, 0);
    });

    it('no genera nada con los valores por defecto', () => {
        assert.equal(buildDockStylesheet({margin: 0, iconUri: null}), '');
    });

    it('aplica el margen en el lado de cada posicion del dock', () => {
        const css = buildDockStylesheet({margin: 12, iconUri: null});
        assert.match(css, /#dashtodockContainer\.bottom #dash \{ margin-bottom: 12px; \}/);
        assert.match(css, /#dashtodockContainer\.top #dash \{ margin-top: 12px; \}/);
        assert.match(css, /#dashtodockContainer\.left #dash \{ margin-left: 12px; \}/);
        assert.match(css, /#dashtodockContainer\.right #dash \{ margin-right: 12px; \}/);
        assert.doesNotMatch(css, /show-apps-icon/);
    });

    it('pinta el icono propio y oculta el original', () => {
        const css = buildDockStylesheet({margin: 0, iconUri: 'file:///home/ana/logo%20dock.svg'});
        assert.match(css, /\.show-apps-icon \{/);
        assert.match(css, /background-image: url\("file:\/\/\/home\/ana\/logo%20dock\.svg"\);/);
        assert.match(css, /color: transparent;/);
        assert.doesNotMatch(css, /margin/);
    });

    it('descarta URIs que podrian romper el CSS', () => {
        assert.equal(buildDockStylesheet({margin: 0, iconUri: 'file:///a");} * {color: red'}), '');
        assert.equal(buildDockStylesheet({margin: 0, iconUri: 'https://ejemplo.com/a.png'}), '');
        assert.equal(isSafeCssUri('file:///a/b.png'), true);
        assert.equal(isSafeCssUri('file:///a b.png'), false);
    });

    it('distingue rutas de nombres de icono del tema', () => {
        assert.equal(isIconPath('/usr/share/pixmaps/a.png'), true);
        assert.equal(isIconPath('~/logo.svg'), true);
        assert.equal(isIconPath('file:///tmp/a.png'), true);
        assert.equal(isIconPath('ubuntu-logo-icon'), false);
    });
});
