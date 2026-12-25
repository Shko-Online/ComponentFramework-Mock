const withTests = {
    presets: [
        [
            '@babel/preset-env',
            { shippedProposals: true, useBuiltIns: 'usage', corejs: '3', targets: { node: 'current' } },
        ],
    ],
    plugins: ['babel-plugin-dynamic-import-node', '@babel/plugin-transform-runtime'],
};

// type BabelMode = 'cjs' | 'esm' | 'modern';

const modules = process.env.BABEL_MODE === 'cjs' ? 'auto' : false;

// FIXME: optional chaining introduced in chrome 80, not supported by wepback4
// https://github.com/webpack/webpack/issues/10227#issuecomment-642734920
const targets = process.env.BABEL_MODE === 'modern' ? { chrome: '79' } : 'defaults';

module.exports = {
    ignore: [
        './lib/codemod/src/transforms/__testfixtures__',
        './lib/postinstall/src/__testfixtures__',
        '**/typings.d.ts',
    ],
    presets: [
        [
            '@babel/preset-env',
            {
                shippedProposals: true,
                // Polyfills are up to the application: importing core-js here would make it a dependency of the package
                useBuiltIns: false,
                targets,
                modules,
            },
        ],
        '@babel/preset-typescript',
        '@babel/preset-react',
        '@babel/preset-flow',
    ],
    plugins: [
        ...(modules === false ? ['./scripts/importExtensions.js'] : []),
        [
            '@babel/plugin-proposal-decorators',
            {
                legacy: true,
            },
        ],
        ['@babel/plugin-transform-class-properties', { loose: true }],
        ['@babel/plugin-transform-private-methods', { loose: true }],
        ['@babel/plugin-proposal-private-property-in-object', { loose: true }],
        '@babel/plugin-proposal-export-default-from',
        '@babel/plugin-syntax-dynamic-import',
        ['@babel/plugin-transform-object-rest-spread', { loose: true, useBuiltIns: true }],
        'babel-plugin-macros',
        ['@emotion', { sourceMap: true, autoLabel: 'always' }],
    ],
    env: {
        test: withTests,
    },
    overrides: [
        {
            test: './examples/vue-kitchen-sink',
            presets: ['@vue/babel-preset-jsx'],
            env: {
                test: withTests,
            },
        },
        {
            test: './lib',
            presets: [
                [
                    '@babel/preset-env',
                    {
                        shippedProposals: true,
                        useBuiltIns: 'usage',
                        corejs: '3',
                        modules,
                        targets,
                    },
                ],
                '@babel/preset-react',
            ],
            plugins: [
                ['@babel/plugin-proposal-object-rest-spread', { loose: true, useBuiltIns: true }],
                '@babel/plugin-proposal-export-default-from',
                '@babel/plugin-syntax-dynamic-import',
                ['@babel/plugin-proposal-private-property-in-object', { loose: true }],
                ['@babel/plugin-proposal-class-properties', { loose: true }],
                'babel-plugin-macros',
                ['@emotion', { sourceMap: true, autoLabel: 'always' }],
                'babel-plugin-add-react-displayname',
            ],
            env: {
                test: withTests,
            },
        },
        {
            test: [
                './lib/node-logger',
                './lib/core',
                './lib/core-common',
                './lib/core-server',
                './lib/builder-webpack4',
                './lib/builder-webpack5',
                './lib/codemod',
                './addons/storyshots',
                '**/src/server/**',
                '**/src/bin/**',
            ],
            presets: [
                [
                    '@babel/preset-env',
                    {
                        shippedProposals: true,
                        useBuiltIns: 'usage',
                        targets: {
                            node: '10',
                        },
                        modules,
                        corejs: '3',
                    },
                ],
            ],
            plugins: [
                '@emotion',
                'babel-plugin-macros',
                '@babel/plugin-transform-arrow-functions',
                '@babel/plugin-transform-shorthand-properties',
                '@babel/plugin-transform-block-scoping',
                '@babel/plugin-transform-destructuring',
                ['@babel/plugin-proposal-private-property-in-object', { loose: true }],
                ['@babel/plugin-proposal-class-properties', { loose: true }],
                '@babel/plugin-proposal-object-rest-spread',
                '@babel/plugin-proposal-export-default-from',
            ],
            env: {
                test: withTests,
            },
        },
        {
            test: ['**/virtualModuleEntry.template.js'],
            presets: [
                [
                    '@babel/preset-env',
                    {
                        shippedProposals: true,
                        useBuiltIns: 'usage',
                        targets: {
                            node: '10',
                        },
                        corejs: '3',
                        modules: false,
                    },
                ],
            ],
        },
    ],
};
