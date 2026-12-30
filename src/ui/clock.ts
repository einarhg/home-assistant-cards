// The time, written large.

import { html } from './html.ts';

/** AM and PM are small: a panel is narrow, and 12 hours take more space than 24. */
export function clockHtml(time: string) {
  const [, hours, half] = /^(.*?)\s*([AP]M)?$/i.exec(time)!;
  return html`${hours}${half ? html`<small> ${half}</small>` : ''}`;
}
