import config from '@iobroker/ox-config/oxfmt.config.mjs';

export default {
    ...config,
    // The same exceptions as in oxlint.config.mts. This config also applies to src-admin/ and src-web/.
    ignorePatterns: [
        ...config.ignorePatterns,
        // build output and JSON config
        '/admin/',
        '/www/',
        '/src-admin/build/',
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
        '/src-admin/*.config.mjs',
        '/src-web/*.config.mjs',
        '**/*.test.js',
        '**/adapter-config.d.ts',
    ],
};
