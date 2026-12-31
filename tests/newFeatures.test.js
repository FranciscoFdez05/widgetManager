import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {buildCommandArgv, cleanOutput} from '../core/commandOutput.js';
import {calendarDays, parseTarget, remainingTime} from '../core/countdownModel.js';
import {disableCommands} from '../core/importSafety.js';
import {duplicateWidget} from '../core/layoutActions.js';
import {LayoutHistory} from '../core/layoutHistory.js';
import {parseLayout, serializeLayout, updateWidget} from '../core/layoutModel.js';
import {LayoutStore} from '../core/layoutStore.js';
import {MonitorStore} from '../core/monitorStore.js';
import {parsePowerDevice} from '../core/powerModel.js';
import {matchRule, parseRules, parseTime, ruleKey} from '../core/profileRules.js';
import {parseProfiles, serializeProfiles} from '../core/profiles.js';
import {parseTasks, taskProgress, toggleTask} from '../core/tasksModel.js';
import {readTheme, systemColors} from '../core/theme.js';

/** Doble de Gio.Settings con senales sincronas. */
class FakeSettings {
    constructor(values = {}) {
        this.values = values;
        this.handlers = new Map();
        this.nextId = 1;
        this.writes = 0;
    }

    get_string(key) {
        return this.values[key] ?? '';
    }

    get_double() {
        return 0.85;
    }

    get_int() {
        return 18;
    }

    set_string(key, value) {
        this.writes++;
        this.values[key] = value;
        for (const [signal, callback] of [...this.handlers.values()]) {
            if (signal === `changed::${key}`)
                callback();
        }
    }

    connect(signal, callback) {
        this.handlers.set(this.nextId, [signal, callback]);
        return this.nextId++;
    }

    disconnect(id) {
        this.handlers.delete(id);
    }
}

const entry = (id, extra = {}) => ({id, type: 'clock', col: 0, row: 0, w: 2, h: 2, config: {}, style: {}, ...extra});
const json = (...widgets) => JSON.stringify({version: 1, widgets});

describe('historial', () => {
    it('deshace y rehace, y un cambio nuevo descarta lo rehacible', () => {
        const settings = new FakeSettings({layout: 'a'});
        const history = new LayoutHistory(settings);
        assert.equal(history.undo(), false);
        settings.set_string('layout', 'b');
        settings.set_string('layout', 'c');
        assert.equal(history.undo(), true);
        assert.equal(settings.values.layout, 'b');
        assert.equal(history.canRedo, true);
        history.redo();
        assert.equal(settings.values.layout, 'c');
        history.undo();
        history.undo();
        assert.equal(settings.values.layout, 'a');
        settings.set_string('layout', 'd');
        assert.equal(history.canRedo, false);
        history.undo();
        assert.equal(settings.values.layout, 'a');
    });

    it('limita los pasos, avisa a los suscriptores y se desconecta', () => {
        const settings = new FakeSettings({layout: '0'});
        const history = new LayoutHistory(settings, 2);
        let calls = 0;
        history.subscribe(() => calls++);
        for (const value of ['1', '2', '3'])
            settings.set_string('layout', value);
        assert.equal(calls, 3);
        while (history.undo());
        assert.equal(settings.values.layout, '1');
        history.destroy();
        assert.equal(settings.handlers.size, 0);
    });
});

describe('widgets por monitor', () => {
    const setup = () => {
        const settings = new FakeSettings({layout: json(entry('a'), entry('b', {monitor: 1}), entry('c', {col: 4}))});
        const store = new LayoutStore(settings);
        return {settings, store, view: index => new MonitorStore(store, index, () => 0)};
    };

    it('conserva el monitor al leer y descarta los no validos', () => {
        const layout = parseLayout(json(entry('a', {monitor: 1}), entry('b', {monitor: -2}), entry('c', {monitor: 'x'})));
        assert.deepEqual(layout.widgets.map(({monitor}) => monitor), [1, undefined, undefined]);
        assert.equal(updateWidget(layout, 'a', {col: 3}).widgets[0].monitor, 1);
    });

    it('cada vista solo ve sus widgets y no toca los demas', () => {
        const {store, view} = setup();
        assert.deepEqual(view(0).load().widgets.map(({id}) => id), ['a', 'c']);
        assert.deepEqual(view(1).load().widgets.map(({id}) => id), ['b']);
        view(1).update(layout => ({...layout, widgets: []}));
        assert.deepEqual(store.load().widgets.map(({id}) => id), ['a', 'c']);
    });

    it('no escribe si no cambia nada aunque esten intercalados', () => {
        const {settings, view} = setup();
        assert.equal(view(0).update(layout => updateWidget(layout, 'a', {col: 0})), false);
        assert.equal(settings.writes, 0);
    });

    it('asigna el monitor de la vista a los widgets nuevos', () => {
        const {store, view} = setup();
        view(1).update(layout => ({...layout, widgets: [...layout.widgets, entry('n', {col: 6})]}));
        view(0).update(layout => ({...layout, widgets: [...layout.widgets, entry('m', {col: 8})]}));
        const byId = Object.fromEntries(store.load().widgets.map(widget => [widget.id, widget.monitor]));
        assert.deepEqual([byId.n, byId.m], [1, undefined]);
    });
});

describe('duplicar', () => {
    it('copia la configuracion sin solapar', () => {
        const layout = parseLayout(json(entry('a', {config: {showSeconds: true}, free: {x: 1, y: 2, width: 90, height: 80}})));
        const [source, copy] = duplicateWidget(layout, 'a', 10, 10, () => 'copia').widgets;
        assert.equal(copy.id, 'copia');
        assert.equal(copy.config.showSeconds, true);
        assert.notEqual(copy.config, source.config);
        assert.deepEqual(copy.free, {x: 25, y: 26, width: 90, height: 80});
        assert.ok(copy.col >= 2 || copy.row >= 2);
    });

    it('sin sitio o sin widget devuelve la misma disposicion', () => {
        const layout = parseLayout(json(entry('a')));
        assert.equal(duplicateWidget(layout, 'a', 2, 2), layout);
        assert.equal(duplicateWidget(layout, 'zzz', 9, 9), layout);
    });
});

describe('tareas', () => {
    it('lee, marca y calcula el progreso', () => {
        const source = 'Pan\n\n[x] Leche\n[ ] Huevos\n[X]Agua';
        assert.deepEqual(parseTasks(source).map(({text, done}) => [text, done]),
            [['Pan', false], ['Leche', true], ['Huevos', false], ['Agua', true]]);
        assert.equal(toggleTask(source, 0), '[x] Pan\n[x] Leche\nHuevos\n[x] Agua');
        assert.deepEqual(taskProgress(parseTasks(source)), {done: 2, total: 4, fraction: 0.5});
        assert.equal(taskProgress([]).fraction, 0);
    });
});

describe('cuenta atras', () => {
    it('valida las fechas', () => {
        assert.equal(parseTarget('2027-02-31'), null);
        assert.equal(parseTarget('2027-02-01 25:00'), null);
        assert.equal(parseTarget('manana'), null);
        assert.equal(parseTarget('2027-08-15').hasTime, false);
        assert.equal(parseTarget('2027-08-15 18:30').date.getMinutes(), 30);
    });

    it('cuenta dias de calendario y tiempo restante', () => {
        assert.equal(calendarDays(new Date(2026, 11, 31, 23, 50), new Date(2027, 0, 1)), 1);
        assert.equal(calendarDays(new Date(2026, 2, 1), new Date(2026, 3, 1)), 31);
        assert.deepEqual(remainingTime(new Date(2026, 0, 1, 10, 0), new Date(2026, 0, 2, 11, 5)),
            {days: 1, hours: 1, minutes: 5, past: false});
        assert.equal(remainingTime(new Date(2026, 0, 2), new Date(2026, 0, 1)).past, true);
    });
});

describe('dispositivos con bateria', () => {
    it('interpreta las propiedades de UPower', () => {
        assert.equal(parsePowerDevice({Type: 1, Percentage: 0}), null);
        assert.equal(parsePowerDevice({Type: 2, IsPresent: false, Percentage: 50}), null);
        assert.equal(parsePowerDevice({}), null);
        const laptop = parsePowerDevice({Type: 2, IsPresent: true, Percentage: 81.6, State: 1, Model: 'DELL 123'});
        assert.deepEqual([laptop.name, laptop.percent, laptop.charging], ['', 82, true]);
        assert.equal(parsePowerDevice({Type: 5, Percentage: 40, State: 2, Model: 'MX Master'}).name, 'MX Master');
    });
});

describe('script propio', () => {
    it('pasa el comando como argumento, sin interpolarlo', () => {
        const argv = buildCommandArgv('echo "$HOME"; rm x');
        assert.equal(argv.at(-1), 'echo "$HOME"; rm x');
        assert.ok(!argv[2].includes('rm x'));
    });

    it('limpia colores y limita las lineas', () => {
        assert.equal(cleanOutput('\x1b[31mrojo\x1b[0m\r\nb\nc\n', 2), 'rojo\nb');
    });

    it('al importar se desactivan los comandos', () => {
        const layout = parseLayout(json(entry('a', {type: 'command', config: {enabled: true, command: 'id'}}), entry('b')));
        const result = disableCommands(layout);
        assert.equal(result.disabled, 1);
        assert.equal(result.layout.widgets[0].config.enabled, false);
        assert.equal(result.layout.widgets[0].config.command, 'id');
    });
});

describe('perfiles automaticos', () => {
    const night = {kind: 'time', profile: 'Noche', from: '22:00', to: '07:00'};
    const dock = {kind: 'monitors', profile: 'Mesa', count: 2};

    it('valida horas y reglas', () => {
        assert.equal(parseTime('7:05'), 425);
        assert.equal(parseTime('24:00'), null);
        assert.deepEqual(parseRules(JSON.stringify([night, {kind: 'time', profile: 'X', from: 'a', to: 'b'}, dock, null])), [night, dock]);
        assert.deepEqual(parseRules('roto'), []);
    });

    it('cruza la medianoche y excluye el final', () => {
        const at = minutes => matchRule([night], {minutes, monitors: 1});
        assert.equal(at(23 * 60), night);
        assert.equal(at(60), night);
        assert.equal(at(7 * 60), null);
        assert.equal(matchRule([dock, night], {minutes: 60, monitors: 2}), dock);
        assert.notEqual(ruleKey(night), ruleKey(dock));
        assert.equal(ruleKey(null), '');
    });

    it('los perfiles conservan sus ajustes', () => {
        const layout = {...parseLayout(json(entry('a'))), settings: {'card-color': "'#ffffff'", malo: 3}};
        const restored = parseProfiles(serializeProfiles({Dia: layout})).Dia;
        assert.deepEqual(restored.settings, {'card-color': "'#ffffff'"});
        assert.ok(!serializeLayout(restored).includes('card-color'));
        assert.equal('settings' in parseProfiles(JSON.stringify({A: JSON.parse(json())})).A, false);
    });
});

describe('tema automatico', () => {
    it('solo aplica el estilo del sistema en modo automatico', () => {
        const style = {dark: false, accent: 'teal'};
        const manual = new FakeSettings({'theme-mode': 'manual', 'card-color': '#112233'});
        assert.equal(readTheme(manual, style).cardColor, '#112233');
        const auto = new FakeSettings({'theme-mode': 'auto', 'card-color': '#112233', 'accent-color': '#abcdef'});
        assert.equal(readTheme(auto, style).cardColor, '#fafafa');
        assert.equal(readTheme(auto, style).accentColor, '#2190a4');
        assert.equal(readTheme(auto, {dark: true, accent: null}).accentColor, '#abcdef');
        assert.equal(systemColors({dark: true, accent: null}).foregroundColor, '#ffffff');
    });
});
