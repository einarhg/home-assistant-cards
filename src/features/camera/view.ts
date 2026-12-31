// Home Assistant owns the connection, stream selection and authentication. Only a tap creates a player.
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { readCamera } from '../../devices/camera.ts';
import type { Device } from '../../home/home.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';

type Player = HTMLElement & { hass: HassStates };
interface Helpers {
  createCardElement(config: Record<string, unknown>): Player;
}

export function cameraView(camera: Device<'camera'>, current: () => HassStates | undefined, draw: () => void) {
  let player: Player | undefined, closed = false, failed = false, loading = false;
  async function load() {
    loading = true;
    try {
      const { loadCardHelpers } = window as Window & { loadCardHelpers?: () => Promise<Helpers> };
      const helpers = await loadCardHelpers?.();
      if (closed) return;
      if (helpers) {
        player = helpers.createCardElement({
          type: 'picture-entity', entity: camera.entity, camera_view: 'live', fit_mode: 'contain',
          show_name: false, show_state: false, tap_action: { action: 'none' }, hold_action: { action: 'none' },
        });
      } else failed = true;
    } catch {
      failed = true;
    }
    loading = false;
    if (!closed) queueMicrotask(draw);
  }
  return {
    html(close: Html) {
      const hass = current();
      const { available, says } = readCamera(hass, camera);
      if (!available) player = undefined;
      else if (player && hass) player.hass = hass;
      else if (!loading && !failed) void load();
      return html`<div class="over-head"><b>${camera.name}</b><span>${says}</span>
        <button class="btn quiet" data-more=${camera.entity}>${say('More')}</button>${close}</div>
        <div class="camera-feed">${player ?? (!available ? says : say(failed ? 'Unavailable' : 'Loading…'))}</div>`;
    },
    close() {
      closed = true;
      player?.remove();
    },
  };
}
