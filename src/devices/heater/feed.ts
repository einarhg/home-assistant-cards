// Asks Home Assistant every five minutes what heaters drew, for as long as a card shows them, so that readHeater knows what they are doing.

import type { HassStates } from '../../core/ha.ts';
import { fiveMinutes } from '../../core/history.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { HOUR } from '../../core/time.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { learnPhase, STEP } from './phase.ts';
import type { Draw } from './phase.ts';

/** Long enough to see where the slowest heating of a tub full of cold water began. */
const BACK = 72 * HOUR;

export class HeaterFeed {
  private home: Home | undefined;
  private draws: Record<string, Draw[]> = {};
  private asked = 0;
  private revision = 0;

  /** At every drawing. `changed`: some heater is doing something else than before. */
  follow(hass: HassStates & HassWebSocket, home: Home, changed: () => void) {
    if (home !== this.home) this.stop();
    this.home = home;
    const heaters = devicesOf(home, 'heater').flatMap((h) => (h.power && h.use_temperature !== undefined ? [{ h, power: h.power }] : []));
    const now = Date.now(), revision = this.revision;
    if (!heaters.length || now - this.asked < STEP) return;
    this.asked = now;
    const powers = heaters.map(({ power }) => power), outside = home.outside?.temperature;
    // The last one again: Home Assistant may have been away since.
    const from = Math.max(now - BACK, Math.min(...powers.map((id) => this.draws[id]?.slice(-1)[0]?.at ?? 0)));
    void fiveMinutes(hass, outside ? [...powers, outside] : powers, from, now).then((rows) => {
      if (revision !== this.revision) return;
      const warm = new Map(rows[outside ?? '']?.map(({ start, mean }) => [start, mean])), forecast = outsideReading(hass, home).temp ?? undefined;
      let news = false;
      for (const { h, power } of heaters) {
        const newer = (rows[power] ?? []).map(({ start: at, mean, min, max }): Draw => ({ at, mean, min, max, outside: warm.get(at) ?? forecast }));
        const draws = [...(this.draws[power] ?? []).filter(({ at }) => at >= now - BACK && at < (newer[0]?.at ?? Infinity)), ...newer];
        this.draws[power] = draws;
        news = learnPhase(h, draws) || news;
      }
      if (news) changed();
    }, () => undefined);
  }

  stop() {
    this.revision++;
    this.asked = 0;
    this.draws = {};
  }
}
