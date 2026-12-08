import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    PreviewItem, THEME_PANEL_HEIGHT, buildPreviewBarDeclarations, buildPreviewLayout,
    clockFormat, previewBarHeight, previewBarMargin, readPreviewContent,
} from '../core/panelPreview.js';

const BASE_CONTENT = {
    customized: true, showActivities: true, showClock: true, clockPosition: 'center',
    showA11y: true, showKeyboard: true, showQuickSettings: true,
    appMenuEnabled: false, appMenuPosition: 'left',
};

const FLOATING_OPTIONS = {
    style: 'floating', color: '#102030', opacity: 0.2, dynamicOpacity: true, windowOpacity: 0.9,
    height: 0, margin: 6, radius: 12, borderWidth: 1, borderColor: '#ffffff', borderOpacity: 0.5, shadow: true,
};

describe('vista previa de la barra: distribucion', () => {
    it('reparte los elementos por defecto como GNOME', () => {
        assert.deepEqual(buildPreviewLayout(BASE_CONTENT), {
            left: [PreviewItem.ACTIVITIES],
            center: [PreviewItem.CLOCK],
            right: [PreviewItem.A11Y, PreviewItem.KEYBOARD, PreviewItem.QUICK_SETTINGS],
        });
    });

    it('oculta los elementos desactivados', () => {
        const layout = buildPreviewLayout({
            ...BASE_CONTENT, showActivities: false, showClock: false, showA11y: false, showKeyboard: false,
        });
        assert.deepEqual(layout, {left: [], center: [], right: [PreviewItem.QUICK_SETTINGS]});
    });

    it('pone el reloj al final a la izquierda y al principio a la derecha', () => {
        assert.deepEqual(buildPreviewLayout({...BASE_CONTENT, clockPosition: 'left'}).left,
            [PreviewItem.ACTIVITIES, PreviewItem.CLOCK]);
        assert.equal(buildPreviewLayout({...BASE_CONTENT, clockPosition: 'right'}).right[0], PreviewItem.CLOCK);
    });

    it('coloca el menu de aplicaciones al principio de su caja', () => {
        const layout = buildPreviewLayout({...BASE_CONTENT, appMenuEnabled: true, appMenuPosition: 'left'});
        assert.deepEqual(layout.left, [PreviewItem.APP_MENU, PreviewItem.ACTIVITIES]);
        const right = buildPreviewLayout({...BASE_CONTENT, appMenuEnabled: true, appMenuPosition: 'right'}).right;
        assert.equal(right[0], PreviewItem.APP_MENU);
    });

    it('sin personalizar muestra todo con el reloj en el centro', () => {
        const layout = buildPreviewLayout({
            ...BASE_CONTENT, customized: false, showActivities: false, showClock: false, clockPosition: 'left',
        });
        assert.deepEqual(layout.left, [PreviewItem.ACTIVITIES]);
        assert.deepEqual(layout.center, [PreviewItem.CLOCK]);
    });

    it('usa el centro o la izquierda ante posiciones desconocidas', () => {
        assert.deepEqual(buildPreviewLayout({...BASE_CONTENT, clockPosition: 'arriba'}).center, [PreviewItem.CLOCK]);
        const layout = buildPreviewLayout({...BASE_CONTENT, appMenuEnabled: true, appMenuPosition: 'x'});
        assert.equal(layout.left[0], PreviewItem.APP_MENU);
    });

    it('lee el contenido de los ajustes', () => {
        const values = {
            'topbar-enabled': true, 'topbar-show-activities': false, 'topbar-show-clock': true,
            'topbar-clock-position': 'right', 'topbar-show-a11y': true, 'topbar-show-keyboard': false,
            'topbar-show-quick-settings': true, 'appmenu-enabled': true, 'appmenu-position': 'center',
        };
        const read = key => values[key];
        const content = readPreviewContent({get_boolean: read, get_string: read});
        assert.equal(content.showActivities, false);
        assert.equal(content.clockPosition, 'right');
        assert.equal(content.appMenuPosition, 'center');
    });
});

describe('vista previa de la barra: reloj', () => {
    it('forma el formato con fecha, dia y segundos', () => {
        assert.equal(clockFormat({weekday: true, date: true, seconds: true, hour24: true}), '%a %e %b  %H:%M:%S');
    });

    it('solo hora en 12 horas', () => {
        assert.equal(clockFormat({weekday: false, date: false, seconds: false, hour24: false}), '%l:%M %p');
    });

    it('dia de la semana sin fecha', () => {
        assert.equal(clockFormat({weekday: true, date: false, seconds: false, hour24: true}), '%a  %H:%M');
    });
});

describe('vista previa de la barra: estilo', () => {
    it('sin personalizar usa la barra del tema', () => {
        const css = buildPreviewBarDeclarations(null, false);
        assert.match(css, /min-height: 32px/);
        assert.match(css, /border-radius: 0/);
    });

    it('en bloque aplica radio, borde y sombra', () => {
        const css = buildPreviewBarDeclarations(FLOATING_OPTIONS, false);
        assert.match(css, /background-color: rgba\(16, 32, 48, 0.2\)/);
        assert.match(css, /border-radius: 12px/);
        assert.match(css, /border: 1px solid rgba\(255, 255, 255, 0.5\)/);
        assert.match(css, /box-shadow: 0 2px 8px/);
        assert.doesNotMatch(css, /[^-]height:/);
    });

    it('usa la opacidad con ventana al simularla', () => {
        assert.match(buildPreviewBarDeclarations(FLOATING_OPTIONS, true), /rgba\(16, 32, 48, 0.9\)/);
    });

    it('pegada ignora radio, borde y sombra', () => {
        const css = buildPreviewBarDeclarations({...FLOATING_OPTIONS, style: 'docked'}, false);
        assert.match(css, /border-radius: 0px/);
        assert.match(css, /border: none/);
        assert.match(css, /box-shadow: none/);
    });

    it('calcula altura y separacion', () => {
        assert.equal(previewBarHeight(null), THEME_PANEL_HEIGHT);
        assert.equal(previewBarHeight({...FLOATING_OPTIONS, height: 40}), 40);
        assert.equal(previewBarMargin(FLOATING_OPTIONS), 6);
        assert.equal(previewBarMargin({...FLOATING_OPTIONS, style: 'docked'}), 0);
        assert.equal(previewBarMargin(null), 0);
    });
});
