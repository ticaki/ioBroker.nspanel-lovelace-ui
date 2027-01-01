import type { PageInterface } from '../classes/PageInterface';
import type * as pages from '../types/pages';
import { PageMenu } from './pageMenu';

const PageScheduleMessageDefault: pages.PageScheduleMessage = {
    event: 'entityUpd',
    headline: 'Page Entities',
    navigation: 'button~bSubPrev~~~~~button~bSubNext~~~~',
    options: [],
};

export class PageSchedule extends PageMenu {
    config: pages.cardEntitiesDataItemOptions;
    items: pages.PageBase['items'];

    constructor(config: PageInterface, options: pages.PageBase) {
        super(config, options);
        if (!options.config || options.config.card !== 'cardSchedule') {
            throw new Error('wrong card, should never happen');
        }
        this.iconLeftP = 'arrow-up-bold-outline';
        this.iconLeft = 'arrow-up-bold';
        this.iconRightP = 'arrow-down-bold-outline';
        this.iconRight = 'arrow-down-bold';

        this.config = options.config;
        if (options.items && options.items.card == 'cardSchedule') {
            this.items = options.items;
        }
        this.minUpdateInterval = 1000;
    }

    async init(): Promise<void> {
        const config = structuredClone(this.config);
        // search states for mode auto
        const tempConfig: Partial<pages.cardEntitiesDataItemOptions> =
            this.enums || this.dpInit
                ? await this.basePanel.statesControler.getDataItemsFromAuto(this.dpInit, config, undefined, this.enums)
                : config;
        // create Dataitems
        //this.log.debug(JSON.stringify(tempConfig));
        const tempItem: Partial<pages.cardEntitiesDataItems> = await this.basePanel.statesControler.createDataItems(
            tempConfig,
            this,
        );
        this.items = tempItem as pages.cardEntitiesDataItems;
        // set card because we lose it
        this.items.card = this.card as 'cardSchedule';
        await super.init();
    }

    public async update(): Promise<void> {
        if (!this.visibility || this.items?.card !== 'cardSchedule') {
            return;
        }
        await super.update();
        const message: Partial<pages.PageScheduleMessage> = {};
        const arr = (await this.getOptions([])).slice(0, this.maxItems);
        message.options = arr;

        message.headline = this.library.getTranslation(
            (this.items && this.items.data.headline && (await this.items.data.headline.getString())) ?? '',
        );
        message.navigation = this.getNavigation();
        const msg: pages.PageScheduleMessage = { ...structuredClone(PageScheduleMessageDefault), ...message };

        if (this.isKnobList()) {
            // a knob gets the whole list in several messages
            this.sendKnobList(msg);
            return;
        }
        this.sendToPanel(this.getMessage(msg), false);
    }

    protected async onStateTrigger(): Promise<void> {
        await this.update();
    }
}
