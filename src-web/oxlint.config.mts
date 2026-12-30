import { reactConfig } from '@iobroker/ox-config';

export default {
    ...reactConfig,
    // options are only accepted in the config of the root directory
    options: undefined,
    ignorePatterns: [...reactConfig.ignorePatterns, '/*.config.mjs'],
    rules: {
        // tsconfig.json uses "jsx": "react-jsx"
        'react/react-in-jsx-scope': 'off',
        // the class components have many render helpers and handlers that do not use `this`
        'class-methods-use-this': 'off',
        'jsdoc/require-param': 'off',
        'jsdoc/require-param-description': 'off',
        'jsdoc/require-returns-description': 'off',
    },
};
