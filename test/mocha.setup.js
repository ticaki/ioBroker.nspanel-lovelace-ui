'use strict';

// Sets the tsconfig for tsx. tsx does not check types - tsc --noEmit / npm run check handles that
process.env.TSX_TSCONFIG_PATH = require('path').join(__dirname, '..', 'tsconfig.json');

// Don't silently swallow unhandled rejections
process.on('unhandledRejection', (e) => {
    throw e;
});

// enable the should interface with sinon
// and load chai-as-promised and sinon-chai by default
const sinonChai = require('sinon-chai');
const chaiAsPromised = require('chai-as-promised');
const { should, use } = require('chai');

should();
use(sinonChai);
use(chaiAsPromised);
