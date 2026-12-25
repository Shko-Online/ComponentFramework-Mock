/*
    Copyright (c) 2026 Betim Beja and Shko Online LLC
    Licensed under the MIT license.
*/

const fs = require('node:fs');
const path = require('node:path');

const isFolder = (file) => fs.existsSync(file) && fs.statSync(file).isDirectory();

const addExtension = ({ node: { source } }, { filename }) => {
    if (!source || !/^\.\.?(\/|$)/.test(source.value) || /\.(js|json)$/.test(source.value)) return;
    const isIndex = isFolder(path.resolve(path.dirname(filename), source.value));
    source.value += isIndex ? '/index.js' : '.js';
    // Otherwise the original text of the import is printed
    delete source.extra;
};

const plugin = {
    name: 'import-extensions',
    visitor: {
        ImportDeclaration: addExtension,
        ExportNamedDeclaration: addExtension,
        ExportAllDeclaration: addExtension,
    },
};

/**
 * Babel plugin that adds the file name and the extension to the relative imports.
 * Bundlers and CommonJS find `./folder` and `./file` by themselves, but the ES modules of Node don't.
 */
module.exports = function importExtensions() {
    return plugin;
};
