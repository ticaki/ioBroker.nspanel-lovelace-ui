import React from 'react';
import { splitRuns } from '../protocol/textRuns';
import { Icon } from './Icon';

export interface IconTextProps {
    /** the text, may contain icon glyphs */
    text: string;
    /**
     * Nextion font of the field: the fonts with icons (1, 3, 4) draw them, the text fonts (0, 2, 5) leave them out
     * like the HMI. Undefined: every icon is drawn.
     */
    font?: number;
    /** size of an icon in stage pixels */
    iconSize: number;
    /** css colour of the icons (the text takes the colour of the element) */
    color: string;
    /** style of every icon, e.g. its vertical alignment on the line */
    iconStyle?: React.CSSProperties;
}

/**
 * A text with icons: the icon glyphs as MDI icons of `iconSize` on the text line, the rest as text. Only the
 * runs - font, size, clipping and wrapping come from the element around it.
 */
export class IconText extends React.Component<IconTextProps> {
    render(): React.JSX.Element {
        const { text, font, iconSize, color, iconStyle } = this.props;
        return (
            <React.Fragment>
                {splitRuns(text, font).map((run, i) =>
                    run.kind === 'icon' ? (
                        <Icon
                            key={i}
                            glyph={run.glyph}
                            size={iconSize}
                            color={color}
                            style={iconStyle}
                        />
                    ) : (
                        <React.Fragment key={i}>{run.text}</React.Fragment>
                    ),
                )}
            </React.Fragment>
        );
    }
}
