/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

import { transformSync } from '@babel/core';
import { describe, expect, it } from '@jest/globals';
import path from 'node:path';
import importExtensions from '../scripts/importExtensions';

const transform = (code: string) =>
    transformSync(code, {
        babelrc: false,
        configFile: false,
        filename: path.join(__dirname, '..', 'src', 'index.ts'),
        plugins: [importExtensions],
    })?.code;

describe('importExtensions', () => {
    it.each([
        ["import { a } from './ShkoOnline';", 'import { a } from "./ShkoOnline.js";'],
        ["import { a } from './utils';", 'import { a } from "./utils/index.js";'],
        ["import { a } from '..';", 'import { a } from "../index.js";'],
        ["export { a } from './utils/arrayEqual';", 'export { a } from "./utils/arrayEqual.js";'],
        ["export * from './utils';", 'export * from "./utils/index.js";'],
    ])('completes %s', (code, expected) => {
        expect(transform(code)).toEqual(expected);
    });

    it.each(["import { stub } from 'sinon';", "import './a.js';", "import a from './a.json';", 'export const a = 1;'])(
        'keeps %s',
        (code) => {
            expect(transform(code)).toEqual(code);
        },
    );
});
