import { expect } from 'chai';
import { CHANNEL_ROLES_LIST, assignMissingItemIds, emptyThermo2Entry } from '../../src/lib/types/adminShareConfig';
import {
    emptyPopupPageEntry,
    isPopupPageCard,
    isPopupPageItemRefused,
    popupPageNames,
    popupPageOf,
    popupPageRoles,
    type PopupPageItemFields,
} from './popupPage';

describe('popupPage', () => {
    it('a new page has no item, every other page is none', () => {
        const page = emptyPopupPageEntry('Lamp');
        expect(page).to.include({ card: 'popupPage', uniqueName: 'Lamp', headline: '' });
        expect(popupPageOf(page)?.pageItems).to.deep.equal([]);
        expect(popupPageOf(page)).to.equal(page);
        expect(popupPageOf(emptyThermo2Entry('Heating'))).to.equal(undefined);
        expect(popupPageOf(undefined)).to.equal(undefined);
        expect(isPopupPageCard('cardGrid')).to.equal(false);
    });

    it('the names of the pages that are no target of prev and next', () => {
        const names = popupPageNames([emptyPopupPageEntry('Lamp'), emptyThermo2Entry('Heating')]);
        expect([...names]).to.deep.equal(['Lamp']);
        expect([...popupPageNames(undefined)]).to.deep.equal([]);
    });

    it('its item gets an id like the item of every page', () => {
        const page = popupPageOf(emptyPopupPageEntry('Lamp'));
        const channelId = { valueStateId: 'alias.0.lamp', unit: '', prefix: '', suffix: '', dateFormat: '' as const };
        const [stamped] = assignMissingItemIds([{ ...page, uniqueName: 'Lamp', pageItems: [{ channelId }] }]);
        expect(stamped.pageItems[0]).to.have.property('itemId');
    });

    it('takes lights and timers only', () => {
        for (const role of popupPageRoles) {
            expect(CHANNEL_ROLES_LIST, role).to.include(role);
        }
        const refused = (item: Partial<PopupPageItemFields>): boolean =>
            isPopupPageItemRefused({ raw: false, alexaTimer: false, otherKind: false, role: null, ...item });
        expect(refused({ role: 'dimmer' })).to.equal(false);
        expect(refused({ role: 'level.timer' })).to.equal(false);
        expect(refused({ alexaTimer: true })).to.equal(false);
        expect(refused({ raw: true, role: 'blind' })).to.equal(false);
        expect(refused({})).to.equal(false);
        expect(refused({ role: 'blind' })).to.equal(true);
        expect(refused({ otherKind: true, role: 'light' })).to.equal(true);
    });
});
