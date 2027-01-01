/**
 * Editor of the page type "light / timer as a page" (`popupPage`): name, headline and exactly one item. The page has no
 * navigation of its own, X leads to the previous page.
 */
import React from 'react';
import { Alert, Box, Button, IconButton, Paper, TextField, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import WidgetsIcon from '@mui/icons-material/Widgets';
import { I18n, type IobTheme } from '@iobroker/gui-components';
import type { ConfigGenericProps } from '@iobroker/json-config';
import {
    isMainPageEntry,
    normalizeChannelId,
    type AdminPageItemConfig,
    type AdminPanelConfig,
} from '../../../src/lib/types/adminShareConfig';
import { getPageItemDefaultsByRole } from '../../../src/lib/const/page-item-defaults';
import { DEEP_LINK_OUTLINE, scrollDeepLinkTarget } from '../deepLinkHighlight';
import { assignedPanelName, itemTransferFileName } from '../itemTransfer';
import { popupPageCard, popupPageTimerRoles, toPageEntry, type PopupPageEntry } from '../popupPage';
import { commonNameText } from '../screensaverItemLabel';
import { CardTypeBadge } from './CardTypeBadge';
import ChannelConfigDialog from './ChannelConfigDialog';
import { DocHelp } from './DocHelp';
import { PageHeadlineField } from './PageHeadlineField';
import { rawItemListLabel } from './RawItemConfigDialog';
import { ScreensaverItemDialog, iconSrc } from './ScreensaverItemDialog';

interface PopupPageEditorProps {
    entry: PopupPageEntry;
    onEntryChange: (updated: PopupPageEntry) => void;
    getText: (key: string) => string;
    oContext: ConfigGenericProps['oContext'];
    theme?: IobTheme;
    alive: boolean;
    /** configured panels, for the file name of an exported item */
    panels: AdminPanelConfig[];
    pagesList: string[];
    /** a deep link of the objects tab points to the item */
    highlight?: boolean;
}

interface PopupPageEditorState {
    /** common.name of the channel of the item */
    channelName: { id: string; name: string } | null;
}

export class PopupPageEditor extends React.Component<PopupPageEditorProps, PopupPageEditorState> {
    private dialogRef = React.createRef<ChannelConfigDialog>();
    private itemRef = React.createRef<HTMLDivElement>();
    private mounted = false;

    constructor(props: PopupPageEditorProps) {
        super(props);
        this.state = { channelName: null };
    }

    componentDidMount(): void {
        this.mounted = true;
        void this.loadChannelName();
        if (this.props.highlight) {
            scrollDeepLinkTarget(this.itemRef.current);
        }
    }

    componentDidUpdate(prevProps: PopupPageEditorProps): void {
        if (prevProps.entry !== this.props.entry) {
            void this.loadChannelName();
        }
        if (this.props.highlight && !prevProps.highlight) {
            scrollDeepLinkTarget(this.itemRef.current);
        }
    }

    componentWillUnmount(): void {
        this.mounted = false;
    }

    private item(): AdminPageItemConfig | undefined {
        return this.props.entry.pageItems?.[0] ?? undefined;
    }

    /** id of the channel of the item, '' without one (raw data, Alexa timer) */
    private channelId(): string {
        const item = this.item();
        return item && !item.useNative ? normalizeChannelId(item.channelId).valueStateId : '';
    }

    private async loadChannelName(): Promise<void> {
        const id = this.channelId();
        if (!id || this.state.channelName?.id === id) {
            return;
        }
        let name = '';
        try {
            const obj = await this.props.oContext.socket.getObject(id);
            name = commonNameText(obj?.common?.name, I18n.getLanguage()) ?? '';
        } catch {
            // no object / no rights: the id is shown
        }
        if (this.mounted && this.channelId() === id) {
            this.setState({ channelName: { id, name } });
        }
    }

    /** name of the item as the popup shows it, '' without an item */
    private itemName(): string {
        const item = this.item();
        if (!item) {
            return '';
        }
        if (item.useNative) {
            return rawItemListLabel(item.native);
        }
        const id = this.channelId();
        const channelName = this.state.channelName?.id === id ? this.state.channelName.name : '';
        return (
            item.name ||
            channelName ||
            id ||
            (item.alexaTimer ? this.props.getText('channelConfigDialog_kindAlexaTimer') : '')
        );
    }

    private openItem = (): void => {
        this.dialogRef.current?.openWith(this.item(), false);
    };

    private handleItemSave = (item: AdminPageItemConfig): void => {
        this.props.onEntryChange({ ...this.props.entry, pageItems: [item] });
    };

    private handleItemDelete = (event: React.MouseEvent): void => {
        event.stopPropagation();
        this.props.onEntryChange({ ...this.props.entry, pageItems: [] });
    };

    private renderItem(): React.JSX.Element {
        const { alive, getText, highlight } = this.props;
        const item = this.item();
        if (!item) {
            return (
                <Button
                    variant="outlined"
                    startIcon={<AddIcon />}
                    disabled={!alive}
                    onClick={this.openItem}
                >
                    {getText('popupPage_choose')}
                </Button>
            );
        }
        const icon = item.useNative ? '' : item.trueIcon || getPageItemDefaultsByRole(item.role ?? '')?.iconOn;
        const src = iconSrc(icon);
        return (
            <Paper
                elevation={2}
                ref={this.itemRef}
                onClick={alive ? this.openItem : undefined}
                sx={{
                    maxWidth: 420,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    p: 1,
                    cursor: alive ? 'pointer' : 'not-allowed',
                    opacity: alive ? 1 : 0.45,
                    '&:hover': alive ? { backgroundColor: 'action.hover' } : {},
                    ...(highlight ? DEEP_LINK_OUTLINE : {}),
                }}
            >
                {src ? (
                    ScreensaverItemDialog.coloredIcon(src, 32, 'text.primary')
                ) : (
                    <WidgetsIcon sx={{ fontSize: 32, color: 'text.secondary' }} />
                )}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography noWrap>{this.itemName()}</Typography>
                    {!item.useNative && (
                        <Typography
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            sx={{ display: 'block' }}
                        >
                            {getText(
                                item.alexaTimer || popupPageTimerRoles.includes(item.role ?? '')
                                    ? 'popupPage_timer'
                                    : 'popupPage_light',
                            )}
                        </Typography>
                    )}
                </Box>
                <Tooltip title={getText('Delete')}>
                    <span>
                        <IconButton
                            size="small"
                            color="error"
                            disabled={!alive}
                            onClick={this.handleItemDelete}
                            aria-label={getText('Delete')}
                        >
                            <DeleteIcon fontSize="small" />
                        </IconButton>
                    </span>
                </Tooltip>
            </Paper>
        );
    }

    render(): React.JSX.Element {
        const { entry, getText, oContext, theme, alive, panels, pagesList } = this.props;
        return (
            <Box>
                <Box sx={{ mb: 1, p: 1, borderRadius: 1, backgroundColor: 'action.hover', position: 'relative' }}>
                    <CardTypeBadge
                        card={entry.card}
                        getText={getText}
                    />
                    <TextField
                        fullWidth
                        variant="standard"
                        type="text"
                        label={getText('unique_label')}
                        value={entry.uniqueName}
                        slotProps={{
                            input: {
                                readOnly: true,
                                sx: { backgroundColor: 'transparent', px: 1, fontWeight: 600, width: '50%' },
                            },
                        }}
                        helperText={
                            <>
                                {getText(
                                    isMainPageEntry(toPageEntry(entry)) ? 'page_name_main_locked' : 'page_name_locked',
                                )}
                                <DocHelp topic="pages1.nameFixed" />
                            </>
                        }
                    />
                </Box>

                <PageHeadlineField
                    value={entry.headline}
                    font={entry.headlineFont}
                    onFontChange={headlineFont => this.props.onEntryChange({ ...entry, headlineFont })}
                    onChange={headline => this.props.onEntryChange({ ...entry, headline })}
                    getText={getText}
                    oContext={oContext}
                    theme={theme}
                    placeholder={this.itemName()}
                    helperText={getText('popupPage_headlineHint')}
                    disabled={!alive}
                />

                <Typography
                    variant="subtitle2"
                    sx={{ mb: 1 }}
                >
                    {getText('popupPage_item')}
                </Typography>
                {this.renderItem()}
                {!this.item() && (
                    <Alert
                        severity="warning"
                        sx={{ mt: 2 }}
                    >
                        {getText('popupPage_itemMissing')}
                    </Alert>
                )}
                <Alert
                    severity="info"
                    sx={{ mt: 2 }}
                >
                    {getText('popupPage_description')}
                </Alert>

                <ChannelConfigDialog
                    ref={this.dialogRef}
                    socket={oContext.socket}
                    adapterName={oContext.adapterName}
                    instance={oContext.instance}
                    theme={theme}
                    themeType={oContext.themeType}
                    oContext={oContext}
                    pagesList={pagesList}
                    currentPageName={entry.uniqueName}
                    currentPageCard={popupPageCard}
                    exportFileName={itemTransferFileName(
                        assignedPanelName(
                            (entry.navigationAssignment ?? []).map(a => a.topic),
                            panels,
                        ),
                        entry.uniqueName,
                        '1',
                    )}
                    hideTriggerButton
                    onSave={this.handleItemSave}
                />
            </Box>
        );
    }
}
