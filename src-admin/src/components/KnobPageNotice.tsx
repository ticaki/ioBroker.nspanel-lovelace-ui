/**
 * Marks a page that is assigned to a knob, but which a knob cannot show or whose PIN cannot be entered there: an alert
 * above the page editor and a small icon in the lists. The page and its assignment stay as they are.
 */
import React from 'react';
import { Alert, Tooltip } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import type { AdminPanelConfig, PageConfigEntry } from '../../../src/lib/types/adminShareConfig';
import { KNOB_ALARM_MAX_DIGITS } from '../../../src/lib/types/knob';
import { KNOB_CODE_ISSUE_KEY, KNOB_PAGE_ISSUE_KEY, knobCodeIssue, knobPageIssue } from '../knobAdmin';

interface KnobPageNoticeProps {
    entry: PageConfigEntry;
    /** all pages, for the target of a page link */
    entries: readonly PageConfigEntry[];
    panels: readonly AdminPanelConfig[];
    /** service PIN of the instance, a page can use it instead of its own */
    servicePin: string;
    getText: (key: string) => string;
    /** `alert` = text above the editor, `icon` = icon with the text as tooltip */
    variant: 'alert' | 'icon';
}

export class KnobPageNotice extends React.Component<KnobPageNoticeProps> {
    render(): React.JSX.Element | null {
        const { entry, entries, panels, servicePin, getText, variant } = this.props;
        const issue = knobPageIssue(entry, entries, panels);
        const code = knobCodeIssue(entry, entries, panels, servicePin);
        let text: string;
        if (issue) {
            text = getText(KNOB_PAGE_ISSUE_KEY).replace('%s', () => issue.panels.join(', '));
        } else if (code.length) {
            text = getText(KNOB_CODE_ISSUE_KEY)
                .replace('%s', String(KNOB_ALARM_MAX_DIGITS))
                .replace('%s', () => code.join(', '));
        } else {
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
                severity="warning"
                sx={{ mb: 1, flexShrink: 0 }}
                data-knob="page-issue"
            >
                {text}
            </Alert>
        );
    }
}
