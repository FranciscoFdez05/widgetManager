import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {
    deleteProfile,
    MAX_PROFILES,
    parseProfiles,
    ProfileError,
    profileNames,
    saveProfile,
    serializeProfiles,
} from '../core/profiles.js';

const layout = widgets => ({version: 1, widgets});
const clock = {id: 'c', type: 'clock', col: 0, row: 0, w: 2, h: 2, config: {}, style: {}};

describe('perfiles', () => {
    it('guarda, lista y borra perfiles', () => {
        let profiles = saveProfile({}, '  Trabajo  ', layout([clock]));
        profiles = saveProfile(profiles, 'Casa', layout([]));
        assert.deepEqual(profileNames(profiles), ['Casa', 'Trabajo']);
        assert.deepEqual(profileNames(deleteProfile(profiles, 'Casa')), ['Trabajo']);
    });

    it('valida el nombre y el numero maximo', () => {
        assert.throws(() => saveProfile({}, '   ', layout([])), ProfileError);
        assert.throws(() => saveProfile({}, 'x'.repeat(41), layout([])), ProfileError);
        const full = Object.fromEntries(Array.from({length: MAX_PROFILES}, (_, index) => [`p${index}`, layout([])]));
        assert.throws(() => saveProfile(full, 'nuevo', layout([])), ProfileError);
        assert.doesNotThrow(() => saveProfile(full, 'p0', layout([])));
    });

    it('serializa y descarta perfiles corruptos al leer', () => {
        const json = serializeProfiles({Trabajo: layout([clock])});
        const corrupted = JSON.stringify({...JSON.parse(json), Roto: {widgets: 'no'}});
        const parsed = parseProfiles(corrupted);
        assert.deepEqual(Object.keys(parsed), ['Trabajo']);
        assert.equal(parsed.Trabajo.widgets[0].id, 'c');
        assert.deepEqual(parseProfiles('{roto'), {});
        assert.deepEqual(parseProfiles('[]'), {});
    });
});
