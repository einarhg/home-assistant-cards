// Pages opened on one panel are temporary. Music belongs to a separate dashboard view.
import { devicesIn, mainPlayer } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import type { Page } from './config.ts';

const HERE: readonly Page[] = ['home', 'lights', 'covers', 'alarm', 'movie', 'rest'];

export class PanelPages {
  private opened: Page | undefined;

  reset() { this.opened = undefined; }

  /** False leaves the dashboard navigation to the host. */
  open(configured: Page, view: string) {
    const here = HERE.find(page => page === view);
    if (configured === 'music' || !here) return false;
    this.opened = here;
    return true;
  }

  current(configured: Page, home: Home, room: Room | undefined, short: boolean): Page {
    const page = this.opened ?? configured;
    switch (page) {
      case 'covers': return room && devicesIn(home, room.id, 'cover').length ? page : 'home';
      case 'alarm': return room?.alarm ? page : 'home';
      case 'movie': return home.films ? page : 'home';
      case 'music': return mainPlayer(home) ? page : 'home';
      case 'rest': return short ? page : 'home';
      default: return page;
    }
  }
}
