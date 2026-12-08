import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

import {
    buildInstallCommand,
    CALENDAR_DESKTOP_IDS,
    DEPENDENCIES,
    DependencyError,
    DependencyState,
    describeInstallFailure,
    packagesToInstall,
    WEATHER_DESKTOP_IDS,
} from '../core/dependencies.js';

const states = entries => new Map(entries);

describe('dependencias recomendadas', () => {
    it('tiene ids unicos y paquetes con nombre Debian valido', () => {
        const ids = DEPENDENCIES.map(({id}) => id);
        assert.equal(new Set(ids).size, ids.length);
        for (const {packageName} of DEPENDENCIES) {
            if (packageName !== null)
                assert.doesNotThrow(() => buildInstallCommand([packageName]));
        }
    });

    it('solo pide los paquetes de lo que falta', () => {
        const packages = packagesToInstall(DEPENDENCIES, states([
            ['dock', DependencyState.OK],
            ['weatherApp', DependencyState.MISSING],
            ['calendarApp', DependencyState.MISSING],
            ['git', DependencyState.OK],
        ]));
        assert.deepEqual(packages, ['gnome-weather', 'gnome-calendar']);
    });

    it('no pide paquete para un dock desactivado ni para la configuracion', () => {
        const packages = packagesToInstall(DEPENDENCIES, states([
            ['dock', DependencyState.DISABLED],
            ['weatherLocation', DependencyState.MISSING],
        ]));
        assert.deepEqual(packages, []);
    });

    it('trata los ids sin estado como no comprobados', () => {
        assert.deepEqual(packagesToInstall(DEPENDENCIES, new Map()), []);
    });

    it('no repite un paquete compartido por varias dependencias', () => {
        const catalog = [
            {id: 'a', packageName: 'git'},
            {id: 'b', packageName: 'git'},
        ];
        const packages = packagesToInstall(catalog, states([
            ['a', DependencyState.MISSING],
            ['b', DependencyState.MISSING],
        ]));
        assert.deepEqual(packages, ['git']);
    });
});

describe('orden de instalacion', () => {
    it('usa pkexec, apt no interactivo y separa los paquetes con --', () => {
        assert.deepEqual(buildInstallCommand(['git', 'gnome-weather']), [
            'pkexec', 'env', 'DEBIAN_FRONTEND=noninteractive', 'apt-get', 'install', '-y', '--',
            'git', 'gnome-weather',
        ]);
    });

    it('acepta nombres con puntos y signos mas', () => {
        assert.doesNotThrow(() => buildInstallCommand(['libglib2.0-bin', 'libstdc++6']));
    });

    it('rechaza una lista vacia', () => {
        assert.throws(() => buildInstallCommand([]), DependencyError);
    });

    it('rechaza nombres que parecen opciones o llevan espacios', () => {
        for (const bad of ['-y', '--purge', 'git; rm', 'Git', 'a', '', null])
            assert.throws(() => buildInstallCommand([bad]), DependencyError, String(bad));
    });
});

describe('mensaje de fallo', () => {
    it('distingue la autorizacion cancelada o denegada', () => {
        assert.equal(describeInstallFailure(126, ''), 'Se cancelo la autorizacion');
        assert.equal(describeInstallFailure(127, ''), 'No se obtuvo permiso de administrador');
    });

    it('prefiere la ultima linea de error de apt', () => {
        const output = 'Leyendo lista de paquetes...\nE: No se ha podido localizar el paquete gnome-weather\nE: segunda\nfin\n';
        assert.equal(describeInstallFailure(100, output), 'E: segunda');
    });

    it('usa la ultima linea si apt no marca el error', () => {
        assert.equal(describeInstallFailure(1, 'uno\n  dos  \n\n'), 'dos');
    });

    it('da un mensaje con el codigo si no hay salida', () => {
        assert.equal(describeInstallFailure(100, ''), 'apt-get termino con el codigo 100');
        assert.equal(describeInstallFailure(100, null), 'apt-get termino con el codigo 100');
    });
});

describe('sincronia con otros ficheros', () => {
    // shell/launcher.js importa modulos de GNOME Shell y no se puede cargar
    // en Node: se compara su texto.
    const launcherSource = readFileSync(new URL('../shell/launcher.js', import.meta.url), 'utf8');
    const installScript = readFileSync(new URL('../scripts/install.sh', import.meta.url), 'utf8');

    it('usa los mismos ids .desktop que DEFAULT_APPS del lanzador', () => {
        const quoted = ids => ids.map(id => `'${id}'`).join(', ');
        assert.ok(launcherSource.includes(`weather: [${quoted(WEATHER_DESKTOP_IDS)}]`));
        assert.ok(launcherSource.includes(`calendar: [${quoted(CALENDAR_DESKTOP_IDS)}]`));
    });

    it('todos los paquetes estan en RECOMMENDED_PACKAGES de install.sh', () => {
        const block = installScript.match(/RECOMMENDED_PACKAGES=\(([^)]*)\)/);
        assert.ok(block, 'install.sh debe definir RECOMMENDED_PACKAGES');
        const scriptPackages = new Set(block[1].split(/\s+/).filter(Boolean));
        for (const {packageName} of DEPENDENCIES) {
            if (packageName !== null)
                assert.ok(scriptPackages.has(packageName), packageName);
        }
    });
});
