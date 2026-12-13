import React from 'react';
import { Box, Link, Tooltip } from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import { I18n } from '@iobroker/gui-components';
import {
    objectBrowserUrl,
    objectExistsCache,
    stateLinkCandidate,
    type AdminLocation,
    type ObjectLookupSocket,
} from '../stateLink';

/**
 * The location of the admin window: the top window if it can be read (same origin), otherwise the own one.
 *
 * @returns location of the admin page
 */
function adminLocation(): AdminLocation {
    try {
        const top = window.top;
        if (top && top !== window) {
            const { protocol, host, pathname } = top.location;
            return { protocol, host, pathname };
        }
    } catch {
        // other origin - the own location has the same protocol and host
    }
    const { protocol, host, pathname } = window.location;
    return { protocol, host, pathname };
}

/** the props the tooltip adds to its field (capture phase: the field's own handlers stay untouched) */
interface StateLinkChildProps {
    onKeyDownCapture?: React.KeyboardEventHandler;
    onMouseDownCapture?: React.MouseEventHandler;
    onMouseLeave?: React.MouseEventHandler;
}

interface StateLinkTooltipProps {
    /** the object id in the field - the link is only offered if the object exists */
    id: string | undefined | null;
    /** for the existence check, without socket there is no link */
    socket: ObjectLookupSocket | undefined | null;
    /** the field: must take a ref and spread its props onto its root (TextField, Select, an icon, ...) */
    children: React.ReactElement<StateLinkChildProps>;
    /** shown above the link; with a title the tooltip also opens when there is no object */
    title?: React.ReactNode;
    /** where the tooltip sits, default above the field so it does not cover a list that opens below */
    placement?: 'top-start' | 'bottom-start' | 'top' | 'bottom';
}

interface StateLinkTooltipState {
    /** the mouse is over the field or the tooltip */
    open: boolean;
    /** the id the result belongs to */
    checkedId: string;
    exists: boolean;
}

/**
 * Hover over a data point field: if the field holds the id of an existing object, a tooltip offers
 * "Go to data point" - a link that opens the admin object browser with the id selected in a new tab.
 *
 * The existence is checked on hover (cached), not while typing. Typing in the field or pressing the mouse
 * (opening a list or a dialog) closes the tooltip until the mouse comes back. Focus does not open it - the
 * field may be reached with the keyboard while typing.
 */
export class StateLinkTooltip extends React.Component<StateLinkTooltipProps, StateLinkTooltipState> {
    private mounted = false;
    /** typed or pressed the mouse - no tooltip until the mouse has left the field */
    private suppressed = false;

    constructor(props: StateLinkTooltipProps) {
        super(props);
        this.state = { open: false, checkedId: '', exists: false };
    }

    componentDidMount(): void {
        this.mounted = true;
    }

    componentWillUnmount(): void {
        this.mounted = false;
    }

    private currentId(): string {
        return stateLinkCandidate(this.props.id);
    }

    private check(): void {
        const id = this.currentId();
        const { socket } = this.props;
        if (!id || !socket) {
            return;
        }
        const known = objectExistsCache.get(id);
        if (known !== undefined) {
            if (this.state.checkedId !== id || this.state.exists !== known) {
                this.setState({ checkedId: id, exists: known });
            }
            return;
        }
        void objectExistsCache.check(id, socket).then(exists => {
            // the field may have changed meanwhile - only the current id counts
            if (this.mounted && this.currentId() === id) {
                this.setState({ checkedId: id, exists });
            }
        });
    }

    /** the current id has been checked and exists */
    private isLinked(): boolean {
        const id = this.currentId();
        return !!id && !!this.props.socket && this.state.checkedId === id && this.state.exists;
    }

    private hasContent(): boolean {
        return this.isLinked() || !!this.props.title;
    }

    private handleOpen = (): void => {
        if (this.suppressed) {
            return;
        }
        this.check();
        this.setState({ open: true });
    };

    private handleClose = (): void => {
        this.setState({ open: false });
    };

    private handleKeyDownCapture = (e: React.KeyboardEvent): void => {
        this.props.children.props.onKeyDownCapture?.(e);
        this.suppressed = true;
        this.handleClose();
    };

    private handleMouseDownCapture = (e: React.MouseEvent): void => {
        this.props.children.props.onMouseDownCapture?.(e);
        this.suppressed = true;
        this.handleClose();
    };

    private handleMouseLeave = (e: React.MouseEvent): void => {
        this.props.children.props.onMouseLeave?.(e);
        this.suppressed = false;
        // an open tooltip closes itself (with the delay that lets the mouse reach the link); without content
        // the Tooltip does not report the leave, so the flag is reset here
        if (!this.hasContent()) {
            this.handleClose();
        }
    };

    private renderLink(id: string): React.ReactNode {
        return (
            <Link
                href={objectBrowserUrl(id, adminLocation())}
                target="_blank"
                rel="noopener noreferrer"
                color="inherit"
                underline="hover"
                onClick={this.handleClose}
                sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, fontWeight: 500 }}
            >
                {I18n.t('stateLink_toObject')}
                <OpenInNewIcon sx={{ fontSize: '1em' }} />
            </Link>
        );
    }

    render(): React.ReactNode {
        const { children, title, placement } = this.props;
        const id = this.currentId();
        const linked = this.isLinked();
        const content = (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                {title ? <span>{title}</span> : null}
                {linked ? this.renderLink(id) : null}
            </Box>
        );
        return (
            <Tooltip
                title={content}
                open={this.state.open && this.hasContent()}
                onOpen={this.handleOpen}
                onClose={this.handleClose}
                placement={placement ?? 'top-start'}
                enterDelay={400}
                enterNextDelay={400}
                disableFocusListener
                slotProps={{ popper: { modifiers: [{ name: 'offset', options: { offset: [0, -4] } }] } }}
            >
                {/* typing or a pressed mouse (list/dialog opens) closes the tooltip until the mouse comes back */}
                {React.cloneElement(children, {
                    onKeyDownCapture: this.handleKeyDownCapture,
                    onMouseDownCapture: this.handleMouseDownCapture,
                    onMouseLeave: this.handleMouseLeave,
                })}
            </Tooltip>
        );
    }
}
