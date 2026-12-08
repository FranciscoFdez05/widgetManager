import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {timeInWords} from '../core/clockWords.js';
import {addWidgetInFreeSlot} from '../core/layoutActions.js';
import {splitTitle} from '../core/notesText.js';
import {moonPhase} from '../core/solar.js';
import {buildForecastUrl, parseForecast} from '../core/weatherModel.js';
import {WIDGET_TYPES} from '../core/widgetCatalog.js';
import {binaryClockColumns, pushSample, yearProgress} from '../core/widgetGraphics.js';
import {isDaytime} from '../core/worldClock.js';

const emptyLayout = () => ({version: 1, widgets: []});

describe('catalogo ampliado', () => {
    it('cada tipo tiene al menos cinco modelos', () => {
        for (const type of WIDGET_TYPES)
            assert.ok(type.variants.length >= 5, `${type.type}: ${type.variants.length}`);
    });
});

describe('alta con modelo', () => {
    it('anade el widget con el modelo elegido', () => {
        const {layout, added} = addWidgetInFreeSlot(emptyLayout(), 'clock', 20, 10, () => 'c1', 'binary');
        assert.equal(added, true);
        assert.equal(layout.widgets[0].variant, 'binary');
    });

    it('sin modelo o con uno desconocido usa el de por defecto', () => {
        assert.equal(addWidgetInFreeSlot(emptyLayout(), 'clock', 20, 10, () => 'c1').layout.widgets[0].variant, 'digital');
        assert.equal(addWidgetInFreeSlot(emptyLayout(), 'clock', 20, 10, () => 'c1', 'rings').layout.widgets[0].variant,
            'digital');
    });

    it('no anade nada si no cabe', () => {
        const result = addWidgetInFreeSlot(emptyLayout(), 'clock', 2, 1, () => 'c1', 'binary');
        assert.equal(result.added, false);
        assert.equal(result.layout.widgets.length, 0);
    });
});

describe('reloj binario', () => {
    it('codifica cada digito en BCD con el bit alto arriba', () => {
        const columns = binaryClockColumns(19, 5, 42);
        assert.deepEqual(columns.map(column => column.length), [2, 4, 3, 4, 3, 4]);
        assert.deepEqual(columns[0], [false, true]); // 1
        assert.deepEqual(columns[1], [true, false, false, true]); // 9
        assert.deepEqual(columns[2], [false, false, false]); // 0
        assert.deepEqual(columns[3], [false, true, false, true]); // 5
        assert.deepEqual(columns[4], [true, false, false]); // 4
        assert.deepEqual(columns[5], [false, false, true, false]); // 2
    });

    it('los valores maximos caben en sus bits', () => {
        const columns = binaryClockColumns(23, 59, 59);
        assert.deepEqual(columns[0], [true, false]);
        assert.deepEqual(columns[2], [true, false, true]);
    });
});

describe('hora en palabras', () => {
    it('dice las horas en punto, cuartos y medias', () => {
        assert.equal(timeInWords(0, 0), 'Son las doce');
        assert.equal(timeInWords(13, 0), 'Es la una');
        assert.equal(timeInWords(15, 15), 'Son las tres y cuarto');
        assert.equal(timeInWords(9, 30), 'Son las nueve y media');
    });

    it('usa "menos" con la hora siguiente a partir de y treinta y cinco', () => {
        assert.equal(timeInWords(12, 50), 'Es la una menos diez');
        assert.equal(timeInWords(23, 45), 'Son las doce menos cuarto');
        assert.equal(timeInWords(10, 32), 'Son las diez y media');
        assert.equal(timeInWords(10, 33), 'Son las once menos veinticinco');
    });

    it('redondea a cinco minutos y pasa a la hora siguiente desde y cincuenta y ocho', () => {
        assert.equal(timeInWords(14, 58), 'Son las tres');
        assert.equal(timeInWords(14, 2), 'Son las dos');
        assert.equal(timeInWords(14, 3), 'Son las dos y cinco');
    });

    it('rechaza valores fuera de rango', () => {
        assert.throws(() => timeInWords(24, 0), RangeError);
        assert.throws(() => timeInWords(10, 60), RangeError);
        assert.throws(() => timeInWords(1.5, 0), RangeError);
    });
});

describe('progreso del ano', () => {
    it('cuenta el dia del ano empezando en 1', () => {
        const first = yearProgress(new Date(2026, 0, 1, 0, 0));
        assert.equal(first.dayOfYear, 1);
        assert.equal(first.daysInYear, 365);
        assert.equal(first.fraction, 0);
        assert.equal(yearProgress(new Date(2026, 11, 31, 12)).dayOfYear, 365);
    });

    it('tiene en cuenta los anos bisiestos', () => {
        assert.equal(yearProgress(new Date(2028, 11, 31)).dayOfYear, 366);
        assert.equal(yearProgress(new Date(2028, 1, 29)).daysInYear, 366);
    });

    it('la fraccion crece y queda entre 0 y 1', () => {
        const middle = yearProgress(new Date(2026, 6, 2));
        assert.ok(middle.fraction > 0.49 && middle.fraction < 0.51, String(middle.fraction));
    });
});

describe('historial de la grafica', () => {
    it('conserva las ultimas muestras sin modificar la original', () => {
        const original = [0.1, 0.2];
        const next = pushSample(original, 0.3, 2);
        assert.deepEqual(next, [0.2, 0.3]);
        assert.deepEqual(original, [0.1, 0.2]);
    });

    it('acota las muestras y valida el limite', () => {
        assert.deepEqual(pushSample([], 1.7, 3), [1]);
        assert.deepEqual(pushSample([], Number.NaN, 3), [0]);
        assert.throws(() => pushSample([], 0.5, 0), RangeError);
    });
});

describe('nota con titular', () => {
    it('separa la primera linea con texto del resto', () => {
        assert.deepEqual(splitTitle('\n  Compra \nleche\npan\n'), {title: 'Compra', body: 'leche\npan'});
        assert.deepEqual(splitTitle('Solo titulo'), {title: 'Solo titulo', body: ''});
    });

    it('sin texto devuelve cadenas vacias', () => {
        assert.deepEqual(splitTitle(''), {title: '', body: ''});
        assert.deepEqual(splitTitle('  \n \n'), {title: '', body: ''});
        assert.deepEqual(splitTitle(undefined), {title: '', body: ''});
    });
});

describe('dia y noche en el reloj mundial', () => {
    it('considera dia de 7:00 a 19:59', () => {
        assert.equal(isDaytime(6), false);
        assert.equal(isDaytime(7), true);
        assert.equal(isDaytime(19), true);
        assert.equal(isDaytime(20), false);
        assert.equal(isDaytime(0), false);
    });
});

describe('fase lunar para el dibujo', () => {
    it('da la parte del ciclo transcurrida', () => {
        assert.ok(moonPhase(new Date(Date.UTC(2024, 0, 11, 11, 57))).cycleFraction < 0.02);
        const full = moonPhase(new Date(Date.UTC(2024, 0, 25, 17, 54))).cycleFraction;
        assert.ok(Math.abs(full - 0.5) < 0.03, String(full));
    });
});

describe('tiempo detallado', () => {
    const baseJson = {
        current: {time: '2026-12-07T10:15', temperature_2m: 12.4, weather_code: 2, is_day: 1},
        hourly: {time: [], temperature_2m: [], weather_code: [], is_day: []},
        daily: {temperature_2m_max: [15], temperature_2m_min: [6]},
    };

    it('pide sensacion termica, humedad y viento', () => {
        const url = buildForecastUrl({latitude: 40.4, longitude: -3.7}, 'celsius');
        assert.match(decodeURIComponent(url), /apparent_temperature,relative_humidity_2m,wind_speed_10m/);
    });

    it('lee los datos detallados', () => {
        const json = {...baseJson, current: {...baseJson.current,
            apparent_temperature: 10.1, relative_humidity_2m: 81, wind_speed_10m: 14.2}};
        const {current} = parseForecast(json, 0);
        assert.equal(current.apparentTemperature, 10.1);
        assert.equal(current.humidity, 81);
        assert.equal(current.windSpeed, 14.2);
    });

    it('los datos que faltan quedan a null', () => {
        const {current} = parseForecast({...baseJson, current: {...baseJson.current, wind_speed_10m: 'x'}}, 0);
        assert.equal(current.apparentTemperature, null);
        assert.equal(current.humidity, null);
        assert.equal(current.windSpeed, null);
    });
});
