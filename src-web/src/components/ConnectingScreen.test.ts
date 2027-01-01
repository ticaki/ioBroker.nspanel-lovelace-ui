import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConnectingScreen } from './ConnectingScreen';
import appSource from '../App.tsx?raw';

describe('ConnectingScreen', () => {
    it('draws no display before the model is known, it could only be the wrong one', () => {
        const html = renderToStaticMarkup(React.createElement(ConnectingScreen, { status: 'connecting' }));
        expect(html).toContain('data-connecting');
        expect(html).not.toContain('data-stage');
        expect(html).not.toContain('data-hardware');
        // the notice comes only after a moment
        expect(html).not.toContain('<svg');
    });

    it('stands in the app before every display', () => {
        const screen = appSource.indexOf('<ConnectingScreen');
        expect(screen).toBeGreaterThan(0);
        expect(screen).toBeLessThan(appSource.indexOf('<DeviceFrame'));
    });
});
