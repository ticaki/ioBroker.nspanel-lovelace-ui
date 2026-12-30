import { requiredScriptDataPoints } from '../const/config-manager-const';

import { promises as fsp } from 'node:fs';
import * as path from 'node:path';

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const esc = (s: string | undefined): string => (s ?? '').replace(/\|/g, '\\|');

/**
 * Generates doc/de/ALIAS.md with table of contents and channel/state documentation.
 * Called by the build task `sync:datapoints` in tasks.ts, not at adapter runtime.
 *
 * @param repoRoot absolute path of the repository root
 */
export async function generateAliasDocumentation(repoRoot: string): Promise<void> {
    const header =
        '| Channel role | State ID | common.type | common.role | required | common.write | description |\n' +
        '| :---: | :--- | :--- | :--- | :---: | :---: | :--- |\n';

    let toc = '# Table of contents\n';
    let body = '';

    toc += `* [Remarks](#${slug('Remarks')})\n`;

    const folders = Object.keys(requiredScriptDataPoints).sort();

    for (const folder of folders) {
        const data = requiredScriptDataPoints[folder as keyof typeof requiredScriptDataPoints];
        const sectionAnchor = slug(folder);

        toc += `* [${folder}](#${sectionAnchor})\n`;
        body += `\n### ${folder}\n${header}`;

        const keys = Object.keys(data.data).sort();
        let firstRow = true;

        for (const key of keys) {
            const row = data.data[key as keyof typeof data.data];
            if (!row) {
                continue;
            }

            const channelCol = firstRow ? `**${folder}**` : '"';
            firstRow = false;

            body += `| ${channelCol} | ${
                row.useKey ? esc(key) : `~~${esc(key)}~~`
            } | ${esc(getStringOrArray(row.type))} | ${esc(
                getStringOrArray(row.role),
            )} | ${row.required ? 'X' : ''} | ${row.writeable ? 'X' : ''} | ${esc(row.description)} |\n`;
        }
    }

    body =
        `\n## Remarks\n\n` +
        `- (not fully implemented) Crossed out DPs can be named arbitrarily. Use the struck key only for questions in issues or in the forum.\n` +
        `\n${body}`;

    const out = `${toc}\n${body}`;
    await fsp.writeFile(path.join(repoRoot, 'doc/de/ALIAS.md'), out, 'utf8');
}

export function getStringOrArray(item: string | string[]): string {
    if (Array.isArray(item)) {
        return item.join(', ') || '';
    }
    return item;
}
