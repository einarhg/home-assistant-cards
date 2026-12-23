// What a card lends to the code that works for it: Home Assistant's states, commands, messages and a redraw. Every card
// (base-card.ts) is one. Code takes the parts it needs: Pick<CardHost, 'hass' | 'call'>.

import type { HassStates, ServiceData } from '../core/ha.ts';
import type { Home } from '../home/home.ts';

export interface CardHost {
  readonly home: Home;
  readonly shadowRoot: ShadowRoot;
  readonly isConnected: boolean;
  hass?: HassStates | undefined;
  redraw(): void;
  /** A short message at the bottom of the screen. */
  toast(text: string): void;
  /** Whether Home Assistant accepted the command. */
  call(domain: string, service: string, data: ServiceData): Promise<boolean>;
  /** Shows the message once the command is accepted. */
  report(request: PromiseLike<boolean>, message: string): Promise<void>;
}
