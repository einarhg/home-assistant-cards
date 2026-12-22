import { BaseCard } from '../../shared/base-card.ts';
import { attrOf, stateObj, stateOf } from '../../shared/ha.ts';
import type { HassStates } from '../../shared/ha.ts';
import { clamp } from '../../shared/num.ts';
import { activePlex, controlPlex, plexCss, plexHtml, tickPlex } from '../../shared/plex.ts';
import { dragLevel, levelBarHtml, levelBarRowCss } from '../../shared/level-bar.ts';
import { esc } from '../../shared/text.ts';
import { cinema } from './cinema.ts';
import { panelCss } from '../../shared/panel.ts';

const lamps = { tv: 'Backlight', floor: 'Floor', globe: 'Globes', lava: 'Lava', hallway: 'Hallway', kitchen: 'Kitchen' };
const presets = { film: ['Film', 'play'], intermission: ['Intermission', 'pause'], restore: ['Restore', 'restore'] };
type Group = keyof typeof lamps;
const icons: Record<Group, string> = {
  tv: 'mdi:television-ambient-light', floor: 'mdi:floor-lamp', globe: 'mdi:globe-light',
  lava: 'mdi:lava-lamp', hallway: 'mdi:ceiling-light', kitchen: 'mdi:ceiling-light-multiple',
};
const percent = (v: number) => v ? v + '%' : 'Off';
const groups = Object.keys(lamps) as Group[];
type Preset = 'film' | 'intermission';
type Settings = Record<Preset, Record<Group, number>>;
export type MovieConfig = { lights: Partial<Record<Group, string[]>>; script: string; snapshot: string; settings?: string; plex?: string; tv?: string; mode?: string };

declare global {
  interface HTMLElementTagNameMap {
    'movie-night-card': Movie;
  }
}

/**
 * The `fill` attribute (with `embedded`): as high as its parent, the parts spread out.
 *
 * The `wide` attribute (with `embedded`): on a small landscape touch panel the menu fills the screen without
 * scrolling, the picture and levels on the left, the buttons on the right. The parent gives it its height and its
 * unit --u, and leaves the top left corner free for a back button. --px is one pixel on a panel 375 high.
 */
const px = (n: number) => `calc(var(--px)*${n})`;
/** One rule per line, each only for the wide layout. */
const wide = (rules: string) => rules.trim().split('\n').map((rule) => ':host([wide]) ' + rule.trim()).join('\n');
const wideCss = `@media (orientation:landscape){
  :host([wide]){--px:calc(var(--u,1vmin)*.26667)}
  :host([wide]),:host([wide]) main,:host([wide]) article{height:100%}
  ${wide(`
    article{width:100%;border:0;border-radius:0;background:none;padding:0;display:grid;grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto;gap:${px(8)} ${px(16)}}
    article>header{grid-column:1/-1;min-height:${px(48)};padding-left:${px(60)}}
    h2{font-size:${px(26)}}
    h2 ha-icon{--mdc-icon-size:${px(25)}}
    header span{font-size:${px(15)}}
    :is(.scene,.plex){margin:0;grid-area:2/1}
    .scene svg{border-radius:${px(16)}}
    .levels{grid-area:3/1;margin:0;display:grid;grid-template-columns:repeat(3,1fr);text-align:left;gap:${px(6)} ${px(12)};font-size:${px(15)};align-content:center}
    .levels span{display:flex;justify-content:space-between;padding:0 ${px(6)}}
    nav{padding:${px(4)};gap:${px(4)}}
    nav button{min-height:${px(48)}}
    article>nav{grid-area:2/2/4;grid-template-columns:1fr;border-radius:${px(20)}}
    article>nav button{font-size:${px(18)};border-radius:${px(16)};justify-content:flex-start;padding-left:${px(22)};gap:${px(14)}}
    article>nav button ha-icon{display:block;--mdc-icon-size:${px(24)}}
    .follow{grid-area:4/1;padding:0 ${px(6)};font-size:${px(16)};min-height:${px(48)};--mdc-icon-size:${px(34)}}
    .edit{grid-area:4/2;margin:0;width:100%;min-height:${px(48)};font-size:${px(16)};background:#ffffff12;border-radius:${px(16)};--mdc-icon-size:${px(20)}}
    footer{grid-area:4/1;margin:0;font-size:${px(13)}}
    article:has(.follow)>footer{display:none}
    article:has(fieldset){grid-template-columns:1fr 1fr}
    article:has(fieldset)>footer{grid-area:4/1/5/3;font-size:${px(15)}}
    fieldset{grid-area:3/1/4/3;grid-template-columns:1fr 1fr;margin:0;align-content:start;--lvb-h:${px(52)};--u:${px(8)};gap:${px(6)}}
    article>.pair{grid-area:2/1;grid-template-columns:1fr 1fr;margin:0}
    article>fieldset~.pair{grid-column:2}
    article>.pair button{justify-content:center;padding:0;font-size:${px(16)}}
  `)}}
`;

class Movie extends BaseCard<MovieConfig> {
  pending = false;
  draft: Settings | null = null;
  original = '';
  tab: Preset = 'film';
  message = '';

  constructor() {
    super();
    // Only edit the draft. Live brightness gestures send a service call on release.
    const edit = (event: Event) => {
      const bar = event.target instanceof Element && event.target.closest<HTMLElement>('[data-group]');
      if (!bar || !this.draft || this.pending) return;
      const key = bar.dataset.group as Group;
      const values = this.draft[this.tab];
      const start = values[key];
      const show = (v: number) => {
        bar.classList.toggle('on', v > 0);
        bar.querySelector('.lvb-v')!.textContent = percent(v);
      };
      if (event instanceof PointerEvent && event.isPrimary && event.button === 0) {
        dragLevel(bar, event, {
          onMove: show,
          onEnd: v => {
            if (v == null) this.redraw();
            else values[key] = v;
          },
        });
      } else if (event instanceof KeyboardEvent) {
        const steps: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1,
          PageDown: -10, PageUp: 10, Home: -100, End: 100 };
        const delta = steps[event.key];
        if (delta == null) return;
        event.preventDefault();
        const v = values[key] = clamp(start + delta, 0, 100);
        bar.style.setProperty('--lp', v + '%');
        bar.setAttribute('aria-valuenow', String(v));
        show(v);
      }
    };
    this.shadowRoot.addEventListener('pointerdown', edit);
    this.shadowRoot.addEventListener('keydown', edit);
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
    return this.sigOf(h, [c.plex, c.tv, c.mode, c.settings, c.script, c.snapshot, ...groups.flatMap(k => c.lights[k])]);
  }
  timer?: ReturnType<typeof setInterval>;
  get playerId() { return activePlex(this.hass, this.config.plex, this.config.tv); }
  connectedCallback() { this.afterRender(); }
  disconnectedCallback() { clearInterval(this.timer); }
  override afterRender() {
    clearInterval(this.timer);
    if (!this.isConnected || !this.shadowRoot.querySelector('progress')) return;
    this.tick();
    if (stateOf(this.hass, this.playerId) === 'playing') this.timer = setInterval(() => this.tick(), 1000);
  }
  tick() { tickPlex(this.shadowRoot, this.hass, this.playerId); }
  get following() { return this.saved && stateOf(this.hass, this.config.mode).endsWith(' · Plex'); }
  get ready() {
    return this.activeGroups.every(k => this.config.lights[k]?.length && this.config.lights[k].every(id =>
      ['on','off'].includes(stateOf(this.hass, id))));
  }
  get saved() { return !!stateObj(this.hass, this.config.snapshot); }
  get busy() { return this.pending || stateOf(this.hass, this.config.script) !== 'off'; }
  override async onAction({ a }: DOMStringMap) {
    const settings = this.config.settings;
    if (this.pending) return;
    const id = this.playerId;
    if (id && !this.draft && (a === 'playback' || a === 'back' || a === 'ahead' || a === 'stop')) {
      await controlPlex(this, id, a, () => this.tick());
      return;
    }
    if (a === 'toggle' && this.saved && !this.busy) {
      await this.call('script', this.config.script.slice(7), {preset:this.following ? 'manual' : 'follow'});
      return;
    }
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
        <fieldset ${this.pending ? 'inert' : ''}>${groups.map(k => levelBarHtml({
          name: lamps[k], icon: icons[k], level: values[k], on: values[k] > 0, value: percent(values[k]),
          attrs: `data-group="${k}" tabindex="0" aria-valuemin="0" aria-valuemax="100"`,
        })).join('')}</fieldset>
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
    const playback = plexHtml(this.hass, this.playerId);
    const mode = this.saved ? stateOf(this.hass,this.config.mode).split(' · ')[0] : 'Inactive';
    return `<main><article>
      <header><h2><ha-icon icon="mdi:movie-open-outline"></ha-icon>Movie night</h2><span role="status">${this.config.mode && this.ready && !this.busy ? esc(mode) : status}</span></header>
      ${playback || `<div class="scene" style="${vars}">${cinema}</div>`}
      ${this.config.mode ? `<button class="follow" data-a="toggle" role="switch" aria-checked="${this.following}" ${!this.saved || this.busy ? 'disabled' : ''}>Follow Plex <ha-icon icon="mdi:toggle-switch${this.following ? '' : '-off-outline'}"></ha-icon></button>` : ''}
      <div class="levels">${groups.map((k,i) => `<span>${lamps[k]} <b>${levels[i] == null ? '—' : levels[i]+'%'}</b></span>`).join('')}</div>
      <nav>${Object.entries(presets).map(([key,[title,icon]]) =>
        `<button data-a="${key}" class="${key === 'film' ? 'primary' : ''}" ${this.busy || !this.ready || (key === 'restore' && !this.saved) ? 'disabled' : ''}>
        <ha-icon icon="mdi:${icon}"></ha-icon>${title}</button>`).join('')}</nav>
      ${this.config.settings ? '<button class="edit" data-a="edit"><ha-icon icon="mdi:tune"></ha-icon>Edit presets</button>' : ''}
      <footer>${this.saved ? 'Restore brings back the original lighting. Restarting Home Assistant or reloading scenes clears this snapshot.' : 'Film enables Follow Plex. Intermission keeps the lights up until you choose Film or Restore.'}</footer>
    </article></main>`;
  }
  static override styles = panelCss + levelBarRowCss + `
    ${plexCss}
    .follow{width:100%;min-height:44px;justify-content:space-between;font-size:15px;--mdc-icon-size:34px}
    .follow[aria-checked=true] ha-icon{color:#97d7ff}
    .edit{margin:8px auto 0;min-height:44px;color:#acd7ff;font-weight:500;--mdc-icon-size:19px}
    .pair{grid-template-columns:1fr 1fr;margin-top:14px}
    fieldset{--u:clamp(7px,1.8cqw,8px);--lvb-h:46px;display:grid;gap:6px;border:0;padding:0;margin:12px 0 0;min-width:0}
    .lvb:focus-visible{outline:2px solid #98d6ff;outline-offset:1px}
    :host([embedded]) .scene{margin-top:14px}
    :host([embedded]) .levels{margin:15px 0}
    :host([embedded]) footer{margin-top:12px}
    :host([fill]),:host([fill]) :is(main,article){height:100%}
    :host([fill]) article{display:flex;flex-direction:column;justify-content:space-between}
    .scene{margin-top:22px;--tvglow:#8491ff}
    svg{width:100%;display:block;border-radius:16px}
    .levels{display:flex;justify-content:space-evenly;flex-wrap:wrap;gap:12px;margin:22px 0;color:#bcc8df;font-size:clamp(13px,2cqw,17px)}
    @container(max-width:840px){.levels:has(span:nth-child(6)){display:grid;grid-template-columns:repeat(3,1fr);text-align:center}}
    b{color:white;font-weight:550;margin-left:4px}
    footer{justify-content:center;text-align:center;margin-top:18px;line-height:1.45}
    @container(max-width:540px){.levels,.levels:has(span:nth-child(6)){display:grid;grid-template-columns:1fr 1fr;text-align:center}}
    ${wideCss}
  `;
}

export const movie = ['movie-night-card', Movie, { name: 'Movie night' }] as const;
