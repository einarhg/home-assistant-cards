// Pictures that Home Assistant shows only to who is signed in, such as those of a media library. A picture on the page can't say who asks
// for it, so Home Assistant signs its address.

import { fields, pictureUrl } from './ha.ts';
import type { HassPictures } from './ha.ts';
import type { HassWebSocket } from './history.ts';

/** A signed path stays on the host even after browser URL normalization. */
export function localPicture(path: unknown): path is string {
  return typeof path === 'string' && /^\/(?!\/)/.test(path) && !/[\\\u0000-\u001f\u007f]/.test(path);
}

/** Where such a picture can be loaded from, for so many seconds. `path` is its address in Home Assistant. */
export async function signedUrl(hass: HassWebSocket & HassPictures, path: string, seconds: number) {
  if (!localPicture(path)) throw new Error('Expected a local picture path');
  const signed = fields(await hass.callWS({ type: 'auth/sign_path', path, expires: seconds })).path;
  if (!localPicture(signed)) throw new Error('Home Assistant signed no local address');
  return pictureUrl(hass, signed);
}
