import {describe, it} from 'node:test';
import assert from 'node:assert/strict';

import {compareVersions, parseVersion, VersionError, versionFromMetadata} from '../core/versionCompare.js';

describe('versiones', () => {
    it('completa los componentes que faltan y acepta la v inicial', () => {
        assert.deepEqual(parseVersion('1'), [1, 0, 0]);
        assert.deepEqual(parseVersion(' v0.2 '), [0, 2, 0]);
        assert.deepEqual(parseVersion('10.20.30'), [10, 20, 30]);
    });

    it('rechaza formatos no numericos', () => {
        for (const bad of ['', 'abc', '1.2.3.4', '1.x', '1.2-beta', null, undefined])
            assert.throws(() => parseVersion(bad), VersionError, String(bad));
    });

    it('compara numericamente y no como texto', () => {
        assert.equal(compareVersions('0.1.0', '0.2.0'), -1);
        assert.equal(compareVersions('0.10.0', '0.9.0'), 1);
        assert.equal(compareVersions('1.0', '1.0.0'), 0);
        assert.equal(compareVersions('2.0.0', '1.99.99'), 1);
    });

    it('lee la version de un metadata.json', () => {
        assert.equal(versionFromMetadata('{"uuid": "x", "version-name": "0.2.0"}'), '0.2.0');
        assert.throws(() => versionFromMetadata('{roto'), VersionError);
        assert.throws(() => versionFromMetadata('{"uuid": "x"}'), VersionError);
        assert.throws(() => versionFromMetadata('null'), VersionError);
    });
});
