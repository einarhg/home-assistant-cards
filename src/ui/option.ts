import { html, live } from './html.ts';

/** One choice of a <select>. Somebody may have picked another one, so it is compared with the page. */
export const optionHtml = (value: string, name: string, picked: boolean, disabled = false) =>
  html`<option value=${value} ?selected=${picked} .selected=${live(picked)} ?disabled=${disabled}>${name}</option>`;
