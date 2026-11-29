/**
 * The two small buttons in the title of the item dialogs (page item, screensaver item): export of the shown item as
 * JSON file and import of such a file into the open dialog.
 */
import React from 'react';
import { IconButton } from '@mui/material';
import DownloadIcon from '@mui/icons-material/Download';
import UploadIcon from '@mui/icons-material/Upload';
import { I18n } from '@iobroker/gui-components';
import { downloadJson } from '../downloadJson';
import type { ItemTransferFile } from '../itemTransfer';
import type { DocTopicKey } from '../docTopics';
import { DocTooltip } from './DocHelp';

type ItemTransferButtonsProps = {
    /** section of the documentation, linked in the tooltip of both buttons */
    topic: DocTopicKey;
    /** the item cannot be saved as it is */
    exportDisabled: boolean;
    importDisabled?: boolean;
    /** suggested name of the file */
    fileName: string;
    /** the file of the shown item, null = the item cannot be saved as it is */
    onExport: () => ItemTransferFile | null;
    /** the content of the chosen file */
    onImport: (text: string) => void;
    /** the chosen file could not be read */
    onReadError: (message: string) => void;
};

export class ItemTransferButtons extends React.Component<ItemTransferButtonsProps> {
    private fileInputRef = React.createRef<HTMLInputElement>();
    private unmounted = false;

    componentDidMount(): void {
        this.unmounted = false;
    }

    componentWillUnmount(): void {
        this.unmounted = true;
    }

    private handleExport = (): void => {
        const file = this.props.onExport();
        if (file) {
            downloadJson(this.props.fileName, file);
        }
    };

    private handleFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = (): void => {
            if (!this.unmounted) {
                this.props.onImport(typeof reader.result === 'string' ? reader.result : '');
            }
        };
        reader.onerror = (): void => {
            if (!this.unmounted) {
                this.props.onReadError(
                    I18n.t('importErrorJson').replace('%s', () => String(reader.error?.message ?? '')),
                );
            }
        };
        reader.readAsText(file);
    };

    render(): React.JSX.Element {
        return (
            <>
                <DocTooltip
                    topic={this.props.topic}
                    hint={I18n.t('itemTransfer_export')}
                >
                    <IconButton
                        size="small"
                        onClick={this.handleExport}
                        disabled={this.props.exportDisabled}
                        aria-label={I18n.t('itemTransfer_export')}
                    >
                        <DownloadIcon fontSize="small" />
                    </IconButton>
                </DocTooltip>
                <DocTooltip
                    topic={this.props.topic}
                    hint={I18n.t('itemTransfer_import')}
                >
                    <IconButton
                        size="small"
                        onClick={() => this.fileInputRef.current?.click()}
                        disabled={this.props.importDisabled}
                        aria-label={I18n.t('itemTransfer_import')}
                    >
                        <UploadIcon fontSize="small" />
                    </IconButton>
                </DocTooltip>
                <input
                    ref={this.fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={this.handleFile}
                />
            </>
        );
    }
}
