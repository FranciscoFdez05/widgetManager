import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {readFileSync} from 'node:fs';

import {
    categoryOf, chunk, fitGridColumns, groupByCategory, groupByFolders, layoutSpec, MENU_LAYOUT_GROUPS,
    MENU_LAYOUTS, MENU_REGION_WIDTHS, menuWidthFor, MIN_MENU_WIDTH, normalizeText, parseCategories, readMenuOptions, searchApps, sortApps,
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

describe('disenos del menu', () => {
    const PARTS = new Set(['user', 'avatar', 'favorites', 'places', 'quicklinks', 'session', 'power', 'activities', 'spacer']);
    const MAINS = new Set(['list', 'grid', 'home', 'pinned', 'sections', 'tiles', 'tabs']);

    it('tiene los 24 disenos sin repetir, repartidos en grupos', () => {
        assert.equal(MENU_LAYOUTS.length, 24);
        assert.equal(new Set(MENU_LAYOUTS).size, MENU_LAYOUTS.length);
        assert.ok(MENU_LAYOUT_GROUPS.every(group => group.layouts.length > 0));
    });

    it('coincide con los valores del esquema de ajustes', () => {
        const schema = readFileSync(new URL('../schemas/org.gnome.shell.extensions.widget-manager.gschema.xml', import.meta.url), 'utf8');
        const keyBlock = schema.match(/<key name="appmenu-layout"[\s\S]*?<\/key>/)[0];
        const choices = [...keyBlock.matchAll(/<choice value="([^"]+)"\/>/g)].map(match => match[1]);
        assert.deepEqual(choices, [...MENU_LAYOUTS]);
    });

    it('cada diseno tiene una especificacion completa y coherente', () => {
        for (const id of MENU_LAYOUTS) {
            const spec = layoutSpec(id);
            assert.ok(['composed', 'overview', 'runner'].includes(spec.kind), id);
            assert.ok(['top', 'bottom', 'header', 'none'].includes(spec.search), id);
            assert.ok(MAINS.has(spec.main), id);
            assert.ok(['left', 'right'].includes(spec.columnSide), id);
            assert.ok(spec.widthScale > 0 && spec.widthScale <= 1.5, id);
            const partLists = [spec.header, spec.searchParts, spec.rail, spec.sidebarParts, spec.column, spec.footer];
            for (const parts of partLists.filter(Boolean))
                assert.ok(parts.every(part => PARTS.has(part)), `${id}: parte desconocida`);
            if (spec.viewToggle)
                assert.ok(spec.categories, `${id}: el conmutador necesita categorias`);
            if (spec.searchParts)
                assert.ok(['top', 'bottom'].includes(spec.search), `${id}: botones sin buscador`);
            if (spec.search === 'header')
                assert.ok(spec.header, `${id}: buscador en cabecera sin cabecera`);
            if (spec.sidebarParts)
                assert.ok(['left', 'right'].includes(spec.categories?.side), `${id}: partes sin categorias laterales`);
            if (spec.categories) {
                const {side, style, source} = spec.categories;
                assert.ok(['left', 'right', 'top', 'bottom', 'drill'].includes(side), id);
                assert.ok(['label', 'icon', 'icon-label'].includes(style), id);
                assert.ok(['xdg', 'folders'].includes(source), id);
            }
        }
    });

    it('cada diseno compuesto se distingue de los demas', () => {
        const composed = MENU_LAYOUTS.filter(id => layoutSpec(id).kind === 'composed');
        const serialized = composed.map(id => JSON.stringify(layoutSpec(id)));
        assert.equal(new Set(serialized).size, composed.length);
    });

    it('coloca las piezas como sus equivalentes de ArcMenu', () => {
        assert.equal(layoutSpec('categories-right').categories.side, 'left');
        assert.equal(layoutSpec('sidebar-places').categories.side, 'drill');
        assert.equal(layoutSpec('sidebar-places').search, 'bottom');
        assert.equal(layoutSpec('header-grid').search, 'header');
        assert.deepEqual(layoutSpec('rail-grid').header, ['avatar']);
        assert.equal(layoutSpec('folders').categories.source, 'folders');
        assert.equal(layoutSpec('dash').categories.side, 'bottom');
        assert.equal(layoutSpec('zest').columnSide, 'left');
        assert.equal(layoutSpec('two-column').main, 'grid');
    });

    it('usa el clasico si el diseno no existe', () => {
        assert.deepEqual(layoutSpec('inexistente'), layoutSpec('classic'));
    });

    it('las especificaciones no se pueden modificar', () => {
        assert.throws(() => {
            layoutSpec('grid').main = 'list';
        }, TypeError);
    });
});

describe('columnas de la rejilla', () => {
    const {padding, rail, column, labelSidebar, iconSidebar, tile} = MENU_REGION_WIDTHS;

    it('sin columnas laterales usa las configuradas si caben', () => {
        assert.equal(fitGridColumns(layoutSpec('grid'), padding + tile * 10, 6), 6);
    });

    it('descuenta barra, columna y categorias', () => {
        const width = 900;
        assert.equal(fitGridColumns(layoutSpec('rail-grid'), width, 10), Math.floor((width - padding - rail) / tile));
        assert.equal(fitGridColumns(layoutSpec('header-grid'), width, 10), Math.floor((width - padding - labelSidebar) / tile));
        assert.equal(fitGridColumns(layoutSpec('raven'), width, 10), Math.floor((width - padding - rail - iconSidebar) / tile));
        assert.equal(fitGridColumns({...layoutSpec('grid'), column: ['places']}, width, 10),
            Math.floor((width - padding - column) / tile));
    });

    it('el mosaico usa la mitad de la zona', () => {
        assert.equal(fitGridColumns(layoutSpec('rail-list-tiles'), 1000, 10), Math.floor((1000 - padding - rail) / 2 / tile));
    });

    it('las categorias arriba, abajo o navegables no restan anchura', () => {
        assert.equal(fitGridColumns(layoutSpec('dash'), padding + tile * 4, 10), 4);
        assert.equal(fitGridColumns({...layoutSpec('dash'), categories: {...layoutSpec('dash').categories, side: 'top'}},
            padding + tile * 4, 10), 4);
        assert.equal(fitGridColumns({...layoutSpec('sidebar-places'), column: null}, padding + tile * 4, 10), 4);
    });

    it('nunca baja de una columna', () => {
        assert.equal(fitGridColumns(layoutSpec('rail-list-tiles'), 100, 6), 1);
        assert.equal(fitGridColumns(layoutSpec('grid'), 600, 6, 2000), 1);
    });
});

describe('anchura del menu por diseno', () => {
    it('aplica el factor del diseno', () => {
        assert.equal(menuWidthFor(layoutSpec('grid'), 640), 640);
        assert.equal(menuWidthFor(layoutSpec('icon-categories'), 640), 384);
        assert.equal(menuWidthFor(layoutSpec('folders'), 640), 768);
    });

    it('no baja del minimo', () => {
        assert.equal(menuWidthFor(layoutSpec('icon-categories'), MIN_MENU_WIDTH), MIN_MENU_WIDTH);
    });
});

describe('carpetas de aplicaciones', () => {
    const apps = [
        app('Calculadora', {categories: ['Utility']}),
        app('Tiempo', {categories: ['Utility']}),
        app('Firefox', {categories: ['Network']}),
        app('Discos', {categories: ['System']}),
    ];
    const folder = (id, extra) => ({id, name: id, apps: [], categories: [], excludedApps: [], ...extra});

    it('reparte por ids y categorias y deja las sueltas ordenadas', () => {
        const result = groupByFolders(apps, [
            folder('Utilidades', {categories: ['Utility'], excludedApps: ['tiempo.desktop']}),
            folder('Sistema', {apps: ['discos.desktop']}),
        ]);
        assert.deepEqual(result.folders.map(item => [item.id, item.apps.map(record => record.name)]),
            [['Utilidades', ['Calculadora']], ['Sistema', ['Discos']]]);
        assert.deepEqual(result.loose.map(record => record.name), ['Firefox', 'Tiempo']);
    });

    it('omite carpetas vacias y funciona sin carpetas', () => {
        assert.deepEqual(groupByFolders(apps, [folder('Vacia', {apps: ['no-existe.desktop']})]).folders, []);
        assert.equal(groupByFolders(apps, []).loose.length, apps.length);
        assert.deepEqual(groupByFolders([], [folder('X', {categories: ['Utility']})]), {folders: [], loose: []});
    });
});
