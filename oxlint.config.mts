import config from '@iobroker/ox-config';

export default {
    ...config,
    // unicorn is only needed for numeric-separators-style
    plugins: ['unicorn'],
    // The leading slash limits a pattern to the directory next to this file, so `src/lib/templates/` is still checked.
    // src-admin/ and src-web/ have their own config and are checked by the same run.
    ignorePatterns: [
        ...config.ignorePatterns,
        // build output and JSON config
        '/admin/',
        '/www/',
        // script templates that are delivered to the user unchanged, test setups and build tools
        '/script/',
        '/testumgebung/',
        '/tools/',
        '/test/',
        '/doc/',
        '/img/',
        '/json/',
        '/pages/',
        '/templates/',
        '/*.config.*',
        '**/*.test.js',
        '**/adapter-config.d.ts',
    ],
    overrides: [
        {
            // the render tools run their drawing code inside a browser page (page.evaluate)
            files: ['HMI/tools/*.mjs'],
            env: { browser: true },
        },
    ],
    rules: {
        'require-await': 'off',
        'typescript/require-await': 'off',
        'unicorn/numeric-separators-style': [
            'warn',
            {
                number: { minimumDigits: 5, groupLength: 3 },
                hexadecimal: { minimumDigits: 0, groupLength: 2 },
                binary: { minimumDigits: 0, groupLength: 4 },
                octal: { minimumDigits: 0, groupLength: 3 },
            },
        ],
    },
};
