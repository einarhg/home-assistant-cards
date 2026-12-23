// Home Assistant's icons.

import { esc } from '../core/text.ts';

/** An icon by its name, like mdi:sofa. */
export const haIcon = (name?: string) => `<ha-icon icon="${esc(name)}"></ha-icon>`;
