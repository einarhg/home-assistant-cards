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
type Preset = 'film' | 'intermission';
type Settings = Record<Preset, Record<Group, number>>;
export type MovieConfig = { lights: Partial<Record<Group, string[]>>; script: string; snapshot: string; settings?: string };

declare global {
  interface HTMLElementTagNameMap {
    'movie-night-card': Movie;
  }
}

class Movie extends BaseCard<MovieConfig> {
  pending = false;
  draft: Settings | null = null;
  original = '';
  tab: Preset = 'film';
  message = '';

  constructor() {
    super();
    this.shadowRoot.addEventListener('input', event => {
      const input = event.target;
      if (!this.draft || !(input instanceof HTMLInputElement)) return;
      const key = input.name as Group;
      this.draft[this.tab][key] = input.valueAsNumber;
      const output = input.nextElementSibling;
      if (output) output.textContent = input.value + '%';
    });
  }
  protected override get defaults(): MovieConfig {
    return { lights: { tv: [], floor: [], globe: [], lava: [] }, script: '', snapshot: '' };
  }
  get activeGroups() {
    return groups.filter(k => k !== 'hallway' && k !== 'kitchen' || this.config.lights[k]?.length);
  }
  override signature(h: HassStates | undefined) {
    const c = this.config;
    if (this.draft) return 'editing';
    return this.sigOf(h, [c.settings, c.script, c.snapshot, ...groups.flatMap(k => c.lights[k])]);
  }
  get ready() {
    return this.activeGroups.every(k => this.config.lights[k]?.length && this.config.lights[k].every(id =>
      ['on','off'].includes(stateOf(this.hass, id))));
  }
  get saved() { return !!stateObj(this.hass, this.config.snapshot); }
  get busy() { return this.pending || stateOf(this.hass, this.config.script) !== 'off'; }
  override async onAction({ a }: DOMStringMap) {
    const settings = this.config.settings;
    if (this.pending) return;
    if (a === 'edit' && settings) {
      this.original = stateOf(this.hass, settings);
      try {
        const data: Settings = JSON.parse(this.original);
        for (const preset of [data.film, data.intermission]) {
          if (!this.activeGroups.every(k => Number.isInteger(preset[k]) && preset[k] >= 0 && preset[k] <= 100)) throw Error();
        }
        this.draft = data;
        this.message = '';
        this.redraw();
      } catch { this.toast('Preset levels are unavailable'); }
      return;
    }
    if (this.draft && settings) {
      if (a === 'cancel') this.draft = null;
      if (a === 'film' || a === 'intermission') this.tab = a;
      if (a === 'save') {
        if (this.original !== stateOf(this.hass, settings)) {
          this.message = 'Settings changed elsewhere. Cancel and reopen to load them.';
          this.redraw();
          return;
        }
        this.pending = true;
        this.redraw();
        const ok = await this.call('input_text', 'set_value', { entity_id: settings, value: JSON.stringify(this.draft) });
        this.pending = false;
        if (ok) this.draft = null;
        else this.message = 'Could not save. Try again.';
        this.redraw();
        if (ok) this.toast('Presets saved');
        return;
      }
      this.redraw();
      return;
    }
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
    if (this.draft) {
      const values = this.draft[this.tab];
      return `<main><article><header><h2>Preset brightness</h2><span>0% turns a light off</span></header>
        <nav class="pair">${(['film','intermission'] as const).map(k =>
          `<button data-a="${k}" aria-pressed="${this.tab === k}">${presets[k][0]}</button>`).join('')}</nav>
        <fieldset ${this.pending ? 'disabled' : ''}>${groups.map(k =>
          `<label>${lamps[k]}<input type="range" name="${k}" min="0" max="100" value="${values[k]}"><output>${values[k]}%</output></label>`).join('')}</fieldset>
        <nav class="pair"><button data-a="cancel">Cancel</button><button class="primary" data-a="save" ${this.pending ? 'disabled' : ''}>${this.pending ? 'Saving…' : 'Save both'}</button></nav>
        <footer role="status">${this.message || 'Saving updates both presets without changing the lights.'}</footer></article></main>`;
    }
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
      ${this.config.settings ? '<button class="edit" data-a="edit"><ha-icon icon="mdi:tune"></ha-icon>Edit presets</button>' : ''}
      <footer>${this.saved ? 'Restore brings back the original lighting. Restarting Home Assistant or reloading scenes clears this snapshot.' : 'Film and Intermission save the current lighting first. Restore brings it back.'}</footer>
    </article></main>`;
  }
  static override styles = panelCss + `
    .edit{margin:8px auto 0;min-height:44px;color:#acd7ff;font-weight:500;--mdc-icon-size:19px}
    .pair{grid-template-columns:1fr 1fr;margin-top:14px}
    fieldset{border:0;padding:0;margin:10px 0 0;min-width:0}
    label{display:grid;grid-template-columns:5.5em 1fr 3em;align-items:center;gap:8px;font-size:clamp(13px,3.5cqw,16px)}
    input{width:100%;min-width:0;height:44px;accent-color:#96cbff;margin:0;touch-action:pan-y}
    output{text-align:right;color:#acd7ff}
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
