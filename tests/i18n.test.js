import {readdirSync, readFileSync} from 'node:fs';
import {afterEach, describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {MENU_CATEGORIES, MENU_LAYOUT_GROUPS, OTHER_CATEGORY} from '../core/appMenuModel.js';
import {timeInWords} from '../core/clockWords.js';
import {DEPENDENCIES} from '../core/dependencies.js';
import {DOCK_INFO_INDICATORS} from '../core/dockInfoModel.js';
import {_, setLanguage} from '../core/i18n.js';
import {ENGLISH} from '../core/locales/en.js';
import {parsePowerDevice} from '../core/powerModel.js';
import {moonPhase} from '../core/solar.js';
import {weatherCodeInfo} from '../core/weatherModel.js';
import {CARD_STYLES, WIDGET_TYPES} from '../core/widgetCatalog.js';

const ROOT = new URL('..', import.meta.url);
const SOURCE_DIRS = ['core', 'prefs', 'shell', 'shell/appMenu', 'widgets'];

/** @returns {Array<string>} Claves usadas con _() , _`` y N_() en el codigo. */
function sourceKeys() {
    const keys = new Set();
    for (const dir of SOURCE_DIRS) {
        for (const file of readdirSync(new URL(`${dir}/`, ROOT)).filter(name => name.endsWith('.js') && name !== 'i18n.js')) {
            const source = readFileSync(new URL(`${dir}/${file}`, ROOT), 'utf8');
            for (const match of source.matchAll(/(?<![\w$])N?_\('((?:[^'\\]|\\.)*)'\)/g))
                keys.add(match[1].replace(/\\(.)/g, '$1'));
            for (const match of source.matchAll(/(?<![\w$])_`/g))
                keys.add(templateKey(source, match.index + 2));
        }
    }
    return [...keys];
}

/**
 * Clave de una plantilla: sustituye cada `${...}`, que puede contener otras
 * plantillas anidadas, por su numero.
 */
function templateKey(source, start) {
    let key = '';
    let count = 0;
    for (let index = start; source[index] !== '`'; index++) {
        if (source[index] === '$' && source[index + 1] === '{') {
            let depth = 1;
            index += 2;
            for (; depth > 0; index++) {
                if (source[index] === '{')
                    depth++;
                else if (source[index] === '}')
                    depth--;
            }
            index--;
            key += `{${count++}}`;
        } else {
            key += source[index];
        }
    }
    return key;
}

/** @returns {Array<string>} Textos de los catalogos puros, que se traducen al usarlos. */
function catalogKeys() {
    const fields = WIDGET_TYPES.flatMap(type => type.configFields);
    const moons = Array.from({length: 30}, (_value, day) => moonPhase(new Date(2026, 0, 1 + day)).name);
    const weather = [0, 1, 3, 45, 51, 61, 71, 95].map(code => weatherCodeInfo(code, true).label);
    const devices = [2, 3, 5, 6, 8, 9, 10, 12, 13, 17, 18, 19, 99].map(Type => parsePowerDevice({Type, Percentage: 50}).kind);
    return [
        ...WIDGET_TYPES.flatMap(({name, variants}) => [name, ...variants.map(variant => variant.name)]),
        ...fields.flatMap(({label, hint, choices = []}) => [label, hint, ...choices.map(([, text]) => text)]),
        ...CARD_STYLES.map(([, label]) => label),
        ...MENU_LAYOUT_GROUPS.map(({label}) => label),
        ...[...MENU_CATEGORIES, OTHER_CATEGORY].map(({label}) => label),
        ...DEPENDENCIES.flatMap(({title, purpose}) => [title, purpose]),
        ...DOCK_INFO_INDICATORS.map(({title}) => title),
        ...moons, ...weather, ...devices,
    ].filter(Boolean);
}

describe('traducciones', () => {
    afterEach(() => setLanguage(['es']));

    it('todos los textos tienen traduccion al ingles', () => {
        const missing = [...new Set([...sourceKeys(), ...catalogKeys()])].filter(key => !Object.hasOwn(ENGLISH, key));
        assert.deepEqual(missing, []);
    });

    it('las traducciones conservan los huecos', () => {
        const slots = text => (text.match(/\{\d+\}/g) ?? []).sort();
        for (const [key, value] of Object.entries(ENGLISH))
            assert.deepEqual(slots(value), slots(key), key);
    });

    it('elige el idioma por orden de preferencia', () => {
        assert.equal(setLanguage(['es_ES.UTF-8', 'es', 'C']), 'es');
        assert.equal(setLanguage(['fr_FR.UTF-8', 'fr', 'es']), 'es');
        assert.equal(setLanguage(['de_DE', 'C']), 'en');
        assert.equal(setLanguage(['en_GB.UTF-8', 'es']), 'en');
    });

    it('sustituye los valores y deja intacto lo desconocido', () => {
        const name = 'A {0} B';
        assert.equal(_`Perfil "${name}" guardado`, 'Perfil "A {0} B" guardado');
        setLanguage(['en']);
        assert.equal(_`Perfil "${name}" guardado`, 'Profile "A {0} B" saved');
        assert.equal(_('constructor'), 'constructor');
        assert.equal(_('Mi nota'), 'Mi nota');
    });

    it('dice la hora en ingles', () => {
        setLanguage(['en']);
        assert.equal(timeInWords(15, 15), 'It is quarter past three');
        assert.equal(timeInWords(12, 40), 'It is twenty to one');
    });
});
