/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

// Runs after build-npm-package: tells Node which files are ES modules, and checks that it can load the package.

import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
for (const folder of ['esm', 'modern']) {
    writeFileSync(new URL(`lib/${folder}/package.json`, root), '{ "type": "module" }\n');
}

const { name } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
const namesOf = (exports) =>
    Object.keys(exports)
        .filter((key) => key !== '__esModule')
        .sort((a, b) => a.localeCompare(b));
// The package loads itself by its name, so this also checks the `exports` of the package.json
assert.deepEqual(namesOf(await import(name)), namesOf(createRequire(import.meta.url)(name)));
console.log(`${name} loads as an ES module and as CommonJS`);
