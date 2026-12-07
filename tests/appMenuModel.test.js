import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    categoryOf, chunk, groupByCategory, normalizeText, parseCategories,
    readMenuOptions, searchApps, sortApps,
} from '../core/appMenuModel.js';

/**
 * @param {string} name
 * @param {object} [extra]
 * @returns {object}
 */
function app(name, extra = {}) {
    return {id: `${name.toLowerCase().replace(/\s+/g, '-')}.desktop`, name, categories: [], keywords: [], description: '', ...extra};
}

describe('categorias', () => {
    it('parsea el campo Categories', () => {
        assert.deepEqual(parseCategories('GTK;Utility; ;TextEditor;'), ['GTK', 'Utility', 'TextEditor']);
        assert.deepEqual(parseCategories(null), []);
        assert.deepEqual(parseCategories(''), []);
    });

    it('asigna la primera categoria del menu que coincide', () => {
        assert.equal(categoryOf(['GTK', 'Network', 'WebBrowser']), 'internet');
        assert.equal(categoryOf(['AudioVideo', 'Player']), 'multimedia');
        assert.equal(categoryOf(['Settings', 'Utility']), 'system');
        assert.equal(categoryOf(['X-Rara']), 'other');
        assert.equal(categoryOf([]), 'other');
    });

    it('agrupa omitiendo categorias vacias y ordena por nombre', () => {
        const groups = groupByCategory([
            app('Zeal', {categories: ['Development']}),
            app('Builder', {categories: ['Development']}),
            app('Rara', {categories: ['X-Rara']}),
        ]);
        assert.deepEqual(groups.map(group => group.id), ['development', 'other']);
        assert.deepEqual(groups[0].apps.map(item => item.name), ['Builder', 'Zeal']);
    });

    it('agrupa una lista vacia sin errores', () => {
        assert.deepEqual(groupByCategory([]), []);
    });
});

describe('busqueda', () => {
    const apps = [
        app('Camara', {keywords: ['foto', 'webcam']}),
        app('Firefox', {description: 'Navegador web'}),
        app('Archivos', {keywords: ['carpeta']}),
        app('Mi Firewall'),
        app('Ajustes de Fire'),
    ];

    it('normaliza tildes y mayusculas', () => {
        assert.equal(normalizeText('  CÁMARA '), 'camara');
        assert.equal(normalizeText(undefined), '');
    });

    it('prioriza prefijo del nombre sobre palabra y sobre contenido', () => {
        const names = searchApps(apps, 'fire').map(item => item.name);
        assert.deepEqual(names, ['Firefox', 'Ajustes de Fire', 'Mi Firewall']);
    });

    it('encuentra por palabras clave, descripcion e id', () => {
        assert.deepEqual(searchApps(apps, 'webcam').map(item => item.name), ['Camara']);
        assert.deepEqual(searchApps(apps, 'navegador').map(item => item.name), ['Firefox']);
        assert.deepEqual(searchApps(apps, '.desktop').length, apps.length);
    });

    it('ignora tildes en la consulta', () => {
        assert.deepEqual(searchApps([app('Cámara')], 'camara').map(item => item.name), ['Cámara']);
    });

    it('devuelve vacio con consulta vacia o sin coincidencias', () => {
        assert.deepEqual(searchApps(apps, '   '), []);
        assert.deepEqual(searchApps(apps, 'zzzz'), []);
    });

    it('respeta el limite', () => {
        assert.equal(searchApps(apps, 'a', 2).length, 2);
        assert.equal(searchApps(apps, 'a', -1).length, 0);
    });

    it('ordena sin modificar la lista original', () => {
        const original = [app('b'), app('A')];
        assert.deepEqual(sortApps(original).map(item => item.name), ['A', 'b']);
        assert.equal(original[0].name, 'b');
    });
});

describe('rejilla', () => {
    it('parte en filas', () => {
        assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
        assert.deepEqual(chunk([], 3), []);
    });

    it('rechaza tamanos no validos', () => {
        assert.throws(() => chunk([1], 0), RangeError);
        assert.throws(() => chunk([1], 1.5), RangeError);
    });
});

describe('opciones del menu', () => {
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
        return {get_string: read, get_int: read, get_boolean: read};
    }

    const base = {
        'appmenu-layout': 'grid', 'appmenu-position': 'right', 'appmenu-show-icon': true,
        'appmenu-icon': '  start-here-symbolic ', 'appmenu-label': ' Inicio ', 'appmenu-width': 640,
        'appmenu-height': 540, 'appmenu-grid-columns': 6, 'appmenu-grid-icon-size': 48,
        'appmenu-list-icon-size': 24, 'appmenu-show-recent': true, 'appmenu-show-quick-links': false,
        'appmenu-show-session-buttons': true, 'appmenu-show-user': false,
    };

    it('lee y limpia los valores', () => {
        const options = readMenuOptions(fakeSettings(base));
        assert.equal(options.layout, 'grid');
        assert.equal(options.position, 'right');
        assert.equal(options.icon, 'start-here-symbolic');
        assert.equal(options.label, 'Inicio');
        assert.equal(options.showQuickLinks, false);
    });

    it('usa valores por defecto si el diseno o la posicion no son validos', () => {
        const options = readMenuOptions(fakeSettings({...base, 'appmenu-layout': 'x', 'appmenu-position': 'y'}));
        assert.equal(options.layout, 'classic');
        assert.equal(options.position, 'left');
    });
});
