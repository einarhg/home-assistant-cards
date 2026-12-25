// Home Assistant's icons.

import { html } from './html.ts';

/** An icon by its name, like mdi:sofa. */
export const haIcon = (name?: string) => html`<ha-icon icon=${name ?? ''}></ha-icon>`;
