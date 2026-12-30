// Pictures that Home Assistant shows only to who is signed in, such as those of a media library. A picture on the page can't say who asks
// for it, so Home Assistant signs its address.

import { fields, pictureUrl } from './ha.ts';
import type { HassPictures } from './ha.ts';
import type { HassWebSocket } from './history.ts';

/** Where such a picture can be loaded from, for so many seconds. `path` is its address in Home Assistant. */
export async function signedUrl(hass: HassWebSocket & HassPictures, path: string, seconds: number) {
  const url = pictureUrl(hass, fields(await hass.callWS({ type: 'auth/sign_path', path, expires: seconds })).path);
  if (!url) throw new Error('Home Assistant signed no address');
  return url;
}
