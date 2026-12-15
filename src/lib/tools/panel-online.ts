import type { Library } from '../controller/library';
import * as definition from '../const/definition';

/**
 * Writes the online status of a panel: `info.isOnline` and the inverted `info.unreachable`
 * (role `indicator.maintenance.unreach` for the typedetector) are always written together.
 *
 * @param library - library of the adapter
 * @param infoPath - id of the panel's info channel, e.g. `panels.<id>.info` (with or without the instance namespace)
 * @param online - true if the panel is online
 */
export async function writePanelOnline(library: Library, infoPath: string, online: boolean): Promise<void> {
    await library.writedp(`${infoPath}.isOnline`, online, definition.genericStateObjects.panel.panels.info.isOnline);
    await library.writedp(
        `${infoPath}.unreachable`,
        !online,
        definition.genericStateObjects.panel.panels.info.unreachable,
    );
}
