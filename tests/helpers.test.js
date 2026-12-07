import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {buildMonthMatrix, weekdayOrder} from '../core/calendarModel.js';
import {cpuUsage, formatBytes, parseCpuTimes, parseMeminfo} from '../core/systemParsers.js';
import {buildCardStyle, hexToRgba, normalizeHex, readTheme, sanitizeFontFamily} from '../core/theme.js';

describe('calendario', () => {
    it('ordena los dias empezando por el indicado', () => {
        assert.deepEqual(weekdayOrder(1), [1, 2, 3, 4, 5, 6, 0]);
        assert.deepEqual(weekdayOrder(0), [0, 1, 2, 3, 4, 5, 6]);
    });

    it('construye diciembre de 2026 con semanas de lunes a domingo', () => {
        // El 1 de diciembre de 2026 es martes: un dia de relleno (30 de noviembre).
        const weeks = buildMonthMatrix(2026, 11, 1);
        assert.equal(weeks.length, 5);
        assert.deepEqual(weeks[0][0], {day: 30, inMonth: false, weekday: 1});
        assert.deepEqual(weeks[0][1], {day: 1, inMonth: true, weekday: 2});
        assert.equal(weeks.flat().filter(cell => cell.inMonth).length, 31);
        assert.ok(weeks.every(week => week.length === 7));
    });

    it('maneja febrero bisiesto empezando en domingo', () => {
        const weeks = buildMonthMatrix(2024, 1, 0);
        assert.equal(weeks.flat().filter(cell => cell.inMonth).length, 29);
    });

    it('rechaza un primer dia fuera de rango', () => {
        assert.throws(() => buildMonthMatrix(2026, 0, 7), RangeError);
    });
});

describe('monitor del sistema', () => {
    const stat = 'cpu  100 0 50 800 50 0 0 0 10 0\ncpu0 1 2 3 4\n';

    it('suma idle e iowait y excluye guest del total', () => {
        assert.deepEqual(parseCpuTimes(stat), {idle: 850, total: 1000});
    });

    it('calcula el uso entre dos lecturas', () => {
        assert.equal(cpuUsage({idle: 850, total: 1000}, {idle: 900, total: 1200}), 0.75);
        assert.equal(cpuUsage({idle: 1, total: 10}, {idle: 1, total: 10}), 0);
    });

    it('falla si /proc/stat no tiene la linea cpu', () => {
        assert.throws(() => parseCpuTimes('intr 1 2 3'), Error);
    });

    it('lee la memoria disponible', () => {
        const info = parseMeminfo('MemTotal:       16000 kB\nMemFree:  1000 kB\nMemAvailable:    4000 kB\n');
        assert.deepEqual(info, {totalKb: 16000, availableKb: 4000, usedFraction: 0.75});
        assert.throws(() => parseMeminfo('MemFree: 1 kB'), Error);
    });

    it('formatea bytes', () => {
        assert.equal(formatBytes(512), '512 B');
        assert.equal(formatBytes(1536), '1.5 KiB');
        assert.equal(formatBytes(500 * 1024 ** 3), '500 GiB');
        assert.equal(formatBytes(-5), '0 B');
    });
});

describe('tema', () => {
    it('valida colores', () => {
        assert.equal(normalizeHex('#ABCDEF', '#000000'), '#abcdef');
        assert.equal(normalizeHex('red', '#000000'), '#000000');
        assert.equal(normalizeHex(null, '#000000'), '#000000');
    });

    it('convierte a rgba limitando la opacidad', () => {
        assert.equal(hexToRgba('#ff8000', 0.5), 'rgba(255, 128, 0, 0.5)');
        assert.equal(hexToRgba('#000000', 3), 'rgba(0, 0, 0, 1)');
        assert.throws(() => hexToRgba('fff', 1), RangeError);
    });

    it('impide inyectar CSS a traves de la tipografia', () => {
        assert.equal(sanitizeFontFamily('Inter"; background: red; x:"'), 'Inter background red x');
        assert.equal(sanitizeFontFamily('JetBrains Mono'), 'JetBrains Mono');
    });

    it('genera el estilo de la tarjeta', () => {
        const fakeSettings = {
            get_string: key => ({'card-color': '#101010', 'foreground-color': '#fafafa', 'accent-color': 'bad', 'font-family': ''})[key],
            get_double: () => 0.5,
            get_int: () => 12,
        };
        const theme = readTheme(fakeSettings);
        assert.equal(theme.accentColor, '#e0609a');
        assert.equal(buildCardStyle(theme),
            'background-color: rgba(16, 16, 16, 0.5); color: #fafafa; border-radius: 12px;');
    });
});
