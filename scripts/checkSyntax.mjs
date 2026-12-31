/**
 * Comprueba la sintaxis de todos los modulos de la extension y detecta
 * imports con nombre que no se usan. Los analiza en un solo proceso, que es
 * mucho mas rapido que un `node --check` por fichero; por eso necesita
 * `--experimental-vm-modules` (ver el script `check` de package.json).
 *
 * Los modulos que importan `gi://` o `resource://` no se pueden ejecutar
 * fuera de GNOME Shell, pero si analizar sintacticamente.
 */

import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {SourceTextModule} from 'node:vm';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const SOURCE_DIRS = ['.', 'core', 'shell', 'shell/appMenu', 'widgets', 'prefs'];

/**
 * @param {string} dir
 * @returns {Array<string>} Ficheros .js directos de la carpeta.
 */
function listModules(dir) {
    const absolute = join(ROOT, dir);
    return readdirSync(absolute)
        .filter(name => name.endsWith('.js'))
        .map(name => join(absolute, name))
        .filter(path => statSync(path).isFile());
}

/**
 * @param {string} source
 * @returns {Array<string>} Nombres importados que no vuelven a aparecer.
 */
function findUnusedImports(source) {
    const unused = [];
    const importPattern = /^import\s+(?:\*\s+as\s+(\w+)|(\w+)|\{([^}]+)\})\s+from/gm;
    for (const match of source.matchAll(importPattern)) {
        const names = match[3]
            ? match[3].split(',').map(part => part.trim().split(/\s+as\s+/).pop()).filter(Boolean)
            : [match[1] ?? match[2]];
        const body = source.replace(match[0], '');
        for (const name of names) {
            if (!new RegExp(`\\b${name}\\b`).test(body))
                unused.push(name);
        }
    }
    return unused;
}

let failures = 0;
for (const path of SOURCE_DIRS.flatMap(listModules)) {
    const name = relative(ROOT, path);
    const source = readFileSync(path, 'utf8');
    try {
        // Solo analiza: ni enlaza los imports ni ejecuta el modulo.
        new SourceTextModule(source, {identifier: name});
    } catch (error) {
        failures++;
        console.error(`ERROR sintaxis ${name}\n${error.stack}`);
        continue;
    }
    const unused = findUnusedImports(source);
    if (unused.length > 0) {
        failures++;
        console.error(`ERROR imports sin usar en ${name}: ${unused.join(', ')}`);
    } else {
        console.log(`ok ${name}`);
    }
}
process.exitCode = failures > 0 ? 1 : 0;
