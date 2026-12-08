import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    MIN_ZONE_WIDTH, batteryIconName, buildDockInfoStyle, cityFromTimezone, computeDockInfoZones, formatPercent,
    formatRate, formatTemperature, indicatorSide, networkRate, normalizeSides, parseBattery, parseGWeatherLocations,
    parseNetDev, readDockInfoOptions, setIndicatorSide,
} from '../core/dockInfoModel.js';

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
    return {get_strv: read, get_string: read, get_double: read, get_int: read};
}

const DEFAULTS = Object.freeze({
    'dock-info-left': [],
    'dock-info-right': [],
    'dock-info-weather-city': '',
    'dock-info-color': '#1e1e1e',
    'dock-info-opacity': 0.8,
    'dock-info-radius': 16,
});

describe('ajustes de la informacion junto al dock', () => {
    it('lee los valores por defecto sin indicadores', () => {
        assert.deepEqual(readDockInfoOptions(fakeSettings(DEFAULTS)), {
            left: [], right: [], city: '', color: '#1e1e1e', opacity: 0.8, radius: 16,
        });
    });

    it('descarta desconocidos, repetidos y los que estan en los dos lados, y ordena', () => {
        const options = readDockInfoOptions(fakeSettings({
            ...DEFAULTS,
            'dock-info-left': ['clock', 'nada', 'weather', 'clock'],
            'dock-info-right': ['weather', 'memory', 'cpu'],
            'dock-info-weather-city': '  Sevilla ',
            'dock-info-color': 'rojo',
            'dock-info-opacity': 7,
            'dock-info-radius': -2,
        }));
        assert.deepEqual(options.left, ['weather', 'clock']);
        assert.deepEqual(options.right, ['cpu', 'memory']);
        assert.equal(options.city, 'Sevilla');
        assert.equal(options.color, '#1e1e1e');
        assert.equal(options.opacity, 1);
        assert.equal(options.radius, 0);
    });

    it('mueve, quita y consulta el lado de un indicador', () => {
        let sides = normalizeSides({left: ['cpu'], right: []});
        sides = setIndicatorSide(sides, 'cpu', 'right');
        assert.deepEqual(sides, {left: [], right: ['cpu']});
        sides = setIndicatorSide(sides, 'weather', 'right');
        assert.deepEqual(sides.right, ['weather', 'cpu']);
        assert.equal(indicatorSide(sides, 'weather'), 'right');
        sides = setIndicatorSide(sides, 'weather', 'hidden');
        assert.equal(indicatorSide(sides, 'weather'), 'hidden');
        assert.throws(() => setIndicatorSide(sides, 'nada', 'left'), RangeError);
        assert.throws(() => setIndicatorSide(sides, 'cpu', 'arriba'), RangeError);
    });

    it('genera el estilo del fondo', () => {
        assert.equal(buildDockInfoStyle({color: '#000000', opacity: 0.5, radius: 12}),
            'background-color: rgba(0, 0, 0, 0.5); border-radius: 12px;');
    });
});

describe('zonas a los lados del dock', () => {
    const monitor = {x: 0, y: 0, width: 1920, height: 1080};
    const workArea = {x: 0, y: 32, width: 1920, height: 978};
    const dash = {x: 540, y: 1014, width: 840, height: 62};

    it('coloca una zona a cada lado del bloque, a su misma altura', () => {
        const zones = computeDockInfoZones({monitor, workArea, dash, gap: 8});
        assert.deepEqual(zones.left, {x: 8, y: 1014, width: 524, height: 62});
        assert.deepEqual(zones.right, {x: 1388, y: 1014, width: 524, height: 62});
    });

    it('no hay zonas sin dock, sin franja reservada o con el dock en otro borde', () => {
        assert.equal(computeDockInfoZones({monitor, workArea, dash: null}), null);
        assert.equal(computeDockInfoZones({monitor, workArea: {...workArea, height: 1048}, dash}), null);
        const sideDock = {x: 0, y: 300, width: 70, height: 480};
        assert.equal(computeDockInfoZones({monitor, workArea, dash: sideDock}), null);
    });

    it('anula el lado que no cabe', () => {
        const wide = {x: 20, y: 1014, width: 1800, height: 62};
        const zones = computeDockInfoZones({monitor, workArea, dash: wide, gap: 8});
        assert.equal(zones.left, null);
        assert.ok(zones.right.width >= MIN_ZONE_WIDTH);
    });

    it('funciona en un monitor secundario desplazado', () => {
        const second = {x: 1920, y: 0, width: 1280, height: 1024};
        const area = {x: 1920, y: 0, width: 1280, height: 950};
        const zones = computeDockInfoZones({monitor: second, workArea: area,
            dash: {x: 2360, y: 960, width: 400, height: 56}, gap: 8});
        assert.deepEqual(zones.left, {x: 1928, y: 960, width: 424, height: 56});
        assert.deepEqual(zones.right, {x: 2768, y: 960, width: 424, height: 56});
    });
});

describe('red', () => {
    const NET_DEV = [
        'Inter-|   Receive                                                |  Transmit',
        ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed',
        '    lo:  5000      10    0    0    0     0          0         0     5000      10    0    0    0     0       0          0',
        '  eth0: 1000       5    0    0    0     0          0         0      200       2    0    0    0     0       0          0',
        'wlp2s0: 3000       7    0    0    0     0          0         0      400       3    0    0    0     0       0          0',
    ].join('\n');

    it('suma todas las interfaces menos lo', () => {
        assert.deepEqual(parseNetDev(NET_DEV), {rx: 4000, tx: 600});
        assert.deepEqual(parseNetDev(''), {rx: 0, tx: 0});
    });

    it('calcula la velocidad sin valores negativos', () => {
        assert.deepEqual(networkRate({rx: 0, tx: 100}, {rx: 2048, tx: 50}, 2), {down: 1024, up: 0});
        assert.deepEqual(networkRate({rx: 0, tx: 0}, {rx: 10, tx: 10}, 0), {down: 0, up: 0});
        assert.equal(formatRate(1536), '1.5 KiB/s');
    });
});

describe('formato y bateria', () => {
    it('formatea porcentajes y temperaturas', () => {
        assert.equal(formatPercent(0.424), '42 %');
        assert.equal(formatPercent(3), '100 %');
        assert.equal(formatPercent(Number.NaN), '0 %');
        assert.equal(formatTemperature(21.6), '22 °C');
        assert.equal(formatTemperature(null), '--');
    });

    it('lee la bateria y elige el icono', () => {
        assert.deepEqual(parseBattery('87\n', 'Charging\n'), {percent: 87, charging: true});
        assert.deepEqual(parseBattery('120', 'Discharging'), {percent: 100, charging: false});
        assert.equal(parseBattery('x', 'Full'), null);
        assert.equal(batteryIconName({percent: 87, charging: true}), 'battery-level-90-charging-symbolic');
        assert.equal(batteryIconName({percent: 4, charging: false}), 'battery-level-0-symbolic');
    });
});

describe('ubicacion del sistema', () => {
    it('saca la ciudad de la zona horaria', () => {
        assert.equal(cityFromTimezone('Europe/Madrid'), 'Madrid');
        assert.equal(cityFromTimezone('America/Argentina/Buenos_Aires'), 'Buenos Aires');
        assert.equal(cityFromTimezone('UTC'), null);
        assert.equal(cityFromTimezone('Etc/GMT+3'), null);
        assert.equal(cityFromTimezone(null), null);
    });

    it('lee la primera ubicacion de libgweather con coordenadas en radianes', () => {
        const toRadians = degrees => degrees * Math.PI / 180;
        const place = parseGWeatherLocations([
            [1, ['Antigua', 'XXXX', true, null, null]],
            [2, ['Sin coordenadas', 'YYYY', false, null, null]],
            [2, ['Sevilla', 'LEZL', true, null, [toRadians(37.39), toRadians(-5.98)]]],
        ]);
        assert.equal(place.name, 'Sevilla');
        assert.ok(Math.abs(place.latitude - 37.39) < 1e-9);
        assert.ok(Math.abs(place.longitude - -5.98) < 1e-9);
    });

    it('ignora valores malformados', () => {
        assert.equal(parseGWeatherLocations(null), null);
        assert.equal(parseGWeatherLocations([[2, ['X', 'Y', true, [10, 20], null]]]), null);
        assert.equal(parseGWeatherLocations([[2, 'roto']]), null);
    });
});
