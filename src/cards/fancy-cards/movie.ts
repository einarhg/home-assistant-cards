import { BaseCard } from '../../shared/base-card.ts';
import { attrOf, stateObj, stateOf } from '../../shared/ha.ts';
import type { HassStates } from '../../shared/ha.ts';
import { clamp } from '../../shared/num.ts';
import { cinema } from './cinema.ts';
import { panelCss } from './panel.ts';

const lamps = { tv: 'Backlight', floor: 'Floor', globe: 'Globes', lava: 'Lava', hallway: 'Hallway', kitchen: 'Kitchen' };
const presets = { film: ['Film', 'play'], intermission: ['Intermission', 'pause'], restore: ['Restore', 'restore'] };
type Group = keyof typeof lamps;
const groups = Object.keys(lamps) as Group[];
export type MovieConfig = { lights: Partial<Record<Group, string[]>>; script: string; snapshot: string };

declare global {
  interface HTMLElementTagNameMap {
    'movie-night-card': Movie;
  }
}

class Movie extends BaseCard<MovieConfig> {
  pending = false;
  protected override get defaults(): MovieConfig {
    return { lights: { tv: [], floor: [], globe: [], lava: [] }, script: '', snapshot: '' };
  }
  get activeGroups() {
    return groups.filter(k => k !== 'hallway' && k !== 'kitchen' || this.config.lights[k]?.length);
  }
  override signature(h: HassStates | undefined) {
    const c = this.config;
    return this.sigOf(h, [c.script, c.snapshot, ...groups.flatMap(k => c.lights[k])]);
  }
  get ready() {
    return this.activeGroups.every(k => this.config.lights[k]?.length && this.config.lights[k].every(id =>
      ['on','off'].includes(stateOf(this.hass, id))));
  }
  get saved() { return !!stateObj(this.hass, this.config.snapshot); }
  get busy() { return this.pending || stateOf(this.hass, this.config.script) !== 'off'; }
  override async onAction({ a }: DOMStringMap) {
    if (this.busy || !this.ready || !a || !Object.keys(presets).includes(a) || (a === 'restore' && !this.saved)) return;
    this.pending = true;
    this.redraw();
    try {
      await this.call('script', this.config.script.slice('script.'.length), { preset: a });
    } finally {
      this.pending = false;
      this.redraw();
    }
  }
  level(k: Group) {
    const ids = this.config.lights[k] ?? [];
    if (!ids.length || ids.some(id => !['on','off'].includes(stateOf(this.hass,id)))) return null;
    const total = ids.reduce((sum, id) => sum + (stateOf(this.hass,id) === 'on'
      ? Number(attrOf(this.hass, id, 'brightness') ?? 255) : 0), 0);
    return clamp(Math.round(total / ids.length / 2.55), 0, 100);
  }
  override render() {
    const groups = this.activeGroups;
    const levels = groups.map(k => this.level(k));
    const vars = groups.map((k, i) => {
      const f = (levels[i] ?? 0) / 100;
      return `--${k}glow:${Math.sqrt(f)};--${k}lit:${Math.min(1, Math.sqrt(f * 2))}`;
    }).join(';');
    const script = stateOf(this.hass, this.config.script);
    const status = !['on','off'].includes(script) ? 'Lighting script unavailable' : this.busy ? 'Changing lights…' :
      !this.ready ? 'A light is unavailable' : this.saved ? 'Original lighting saved' :
      ['Living room', ...groups.filter(k => k === 'hallway' || k === 'kitchen').map(k => lamps[k])].join(' · ');
    return `<main><article>
      <header><h2><ha-icon icon="mdi:movie-open-outline"></ha-icon>Movie night</h2><span role="status">${status}</span></header>
      <div class="scene" style="${vars}">${cinema}</div>
      <div class="levels">${groups.map((k,i) => `<span>${lamps[k]} <b>${levels[i] == null ? '—' : levels[i]+'%'}</b></span>`).join('')}</div>
      <nav>${Object.entries(presets).map(([key,[title,icon]]) =>
        `<button data-a="${key}" class="${key === 'film' ? 'primary' : ''}" ${this.busy || !this.ready || (key === 'restore' && !this.saved) ? 'disabled' : ''}>
        <ha-icon icon="mdi:${icon}"></ha-icon>${title}</button>`).join('')}</nav>
      <footer>${this.saved ? 'Restore brings back the original lighting. Restarting Home Assistant or reloading scenes clears the saved settings.' : 'Film and Intermission save the current lighting first. Restore brings it back.'}</footer>
    </article></main>`;
  }
  static override styles = panelCss + `
    :host([embedded]) .scene{margin-top:14px}
    :host([embedded]) .levels{margin:15px 0}
    :host([embedded]) footer{margin-top:12px}
    .scene{margin-top:22px;--tvglow:#8491ff}
    svg{width:100%;display:block;border-radius:16px}
    .levels{display:flex;justify-content:space-evenly;flex-wrap:wrap;gap:12px;margin:22px 0;color:#bcc8df;font-size:clamp(13px,2cqw,17px)}
    @container(max-width:840px){.levels:has(span:nth-child(6)){display:grid;grid-template-columns:repeat(3,1fr);text-align:center}}
    b{color:white;font-weight:550;margin-left:4px}
    footer{justify-content:center;text-align:center;margin-top:18px;line-height:1.45}
    @container(max-width:540px){.levels,.levels:has(span:nth-child(6)){display:grid;grid-template-columns:1fr 1fr;text-align:center}}
  `;
}

export const movie = ['movie-night-card', Movie, { name: 'Movie night' }] as const;
