/**
 * Marks a page that is assigned to a knob, but which a knob cannot show: an alert above the page editor and a small
 * icon in the lists. The page and its assignment stay as they are. The media page is shown with a limit - it only
 * gets a hint above its editor.
 */
import React from 'react';
import { Alert, Tooltip } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { AdminPanelConfig, PageConfigEntry } from '../../../src/lib/types/adminShareConfig';
import { knobPageIssue, knobPageIssueKey } from '../knobAdmin';

interface KnobPageNoticeProps {
    entry: PageConfigEntry;
    /** all pages, for the target of a page link */
    entries: readonly PageConfigEntry[];
    panels: readonly AdminPanelConfig[];
    getText: (key: string) => string;
    /** `alert` = text above the editor, `icon` = icon with the text as tooltip */
    variant: 'alert' | 'icon';
}

export class KnobPageNotice extends React.Component<KnobPageNoticeProps> {
    render(): React.JSX.Element | null {
        const { entry, entries, panels, getText, variant } = this.props;
        const issue = knobPageIssue(entry, entries, panels);
        if (!issue) {
            return null;
        }
        const text = getText(knobPageIssueKey(issue.support)).replace('%s', () => issue.panels.join(', '));
        // the media page is shown: only a hint above its editor, no warning in the lists
        const hint = issue.support === 'media';
        if (variant === 'icon' && hint) {
            return null;
        }
        if (variant === 'icon') {
            return (
                <Tooltip title={text}>
                    <WarningAmberIcon
                        aria-label={text}
                        data-knob="page-issue"
                        sx={{ fontSize: 16, flexShrink: 0, color: 'warning.main' }}
                    />
                </Tooltip>
            );
        }
        return (
            <Alert
                severity={hint ? 'info' : 'warning'}
                sx={{ mb: 1, flexShrink: 0 }}
                data-knob="page-issue"
            >
                {text}
            </Alert>
        );
    }
}
