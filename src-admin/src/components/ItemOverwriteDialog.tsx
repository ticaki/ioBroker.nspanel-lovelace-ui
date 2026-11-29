import React from 'react';
import { I18n } from '@iobroker/gui-components';
import ConfirmDialog from './ConfirmDialog';

type ItemOverwriteDialogProps = {
    open: boolean;
    onConfirm: () => void;
    onClose: () => void;
};

/** asks before an imported item replaces what the item dialog shows */
export class ItemOverwriteDialog extends React.Component<ItemOverwriteDialogProps> {
    render(): React.JSX.Element {
        return (
            <ConfirmDialog
                open={this.props.open}
                onClose={this.props.onClose}
                onConfirm={this.props.onConfirm}
                title={I18n.t('itemTransfer_confirmTitle')}
                description={I18n.t('itemTransfer_confirmText')}
                cancelText={I18n.t('Cancel1')}
                confirmText={I18n.t('itemTransfer_confirmOk')}
            />
        );
    }
}
