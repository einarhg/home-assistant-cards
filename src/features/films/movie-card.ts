import { BaseCard } from '../../ui/base-card.ts';
import { homeStore } from '../../home/store.ts';
import { attrOf, fields, isMissing, stateOf, viewerId } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { filmModule, filmOn, filmPlayers, filmSetup, filmTv, isRunning, readFilm, scriptStart } from '../../devices/player/film.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import type { Films } from '../../home/home.ts';
import { canSet, filmLights, isPreset, presetCall, PRESETS, presetsHtml } from './lights.ts';
import { controlFilm, filmCss, filmHtml, noFilmText, tickFilm } from './player.ts';
import { posters } from './posters.ts';
import { FilmShelf, shelfCss, shelfHtml } from './shelf.ts';
import { canStart, starter } from './starter.ts';
import { html, raw } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { dragLevel, levelKey, levelBarHtml, levelBarRowCss } from '../../ui/level-bar.ts';
import { panelCss } from '../../ui/panel.ts';
import { onlyFor, px, SKY, SOFT, TYPE } from '../../ui/styles.ts';

const percent = (v: number) => v ? v + '%' : say('Off');
/** The presets with levels of their own. */
type Preset = 'film' | 'intermission';
type Group = Films['lamps'][number];
type Levels = Record<Preset, Record<string, number>>;

/**
 * The `buttons-first` attribute (with `embedded`): the presets come before the picture, where little of it shows at first.
 *
 * The `wide` attribute (with `embedded`): on a small landscape touch panel the menu fills the screen without
 * scrolling, the picture on the left, the buttons on the right. The parent gives it its height and its
 * scale --s, and leaves the top left corner free for a back button.
 */
const wideCss = `@media (orientation:landscape){
  :host([wide]),:host([wide]) main,:host([wide]) article{height:100%}
  ${onlyFor(':host([wide])', `
    article{width:100%;border:0;box-shadow:none;border-radius:0;background:none;padding:0;display:grid;
      grid-template-columns:minmax(0,1.72fr) minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) auto auto;
      gap:${px(8)} ${px(16)}}
    article>header{grid-column:1/-1;min-height:${px(48)};padding-left:${px(60)}}
    h2{font-size:${TYPE.page}}
    :is(.scene,.film,.bars){margin:0;grid-area:2/1}
    .shelf{grid-area:2/1/6;margin:0;min-height:0;display:flex;flex-direction:column}
    .posters{flex:1;min-height:0;grid-template:repeat(2,minmax(0,1fr))/repeat(3,auto);justify-content:start}
    .poster{height:100%}
    .posters:not(.begun) .poster{width:auto;aspect-ratio:2/3}
    .posters.begun{flex:none;grid-template:auto/repeat(3,minmax(0,1fr))}
    .begun>:nth-child(n+4){display:none}
    .begun~.posters{grid-template:minmax(0,1fr)/repeat(6,minmax(0,1fr));justify-content:stretch}
    .posters.begun~.posters .poster{aspect-ratio:auto}
    .begun~.posters .name{padding:${px(4)}}
    .scene svg{border-radius:${px(12)}}
    article>nav{grid-area:2/2/4;flex-flow:column nowrap;margin:0}
    article>nav>button{justify-content:flex-start;padding-left:${px(18)};min-height:${px(48)}}
    .follow{grid-area:4/1/6;padding:0 ${px(6)};min-height:${px(48)}}
    .start-lights{grid-area:4/2;padding:0 ${px(6)};min-height:${px(48)};line-height:1.2;text-align:left}
    .edit{grid-area:5/2;margin:0;width:100%;min-height:${px(48)}}
    article:has(fieldset){grid-template-columns:1fr 1fr}
    footer{grid-area:4/1/5/3;margin:0}
    fieldset{grid-area:3/1/4/3;grid-template-columns:1fr 1fr;margin:0;align-content:start;--lvb-h:${px(48)};gap:${px(6)}}
    article>.pair{grid-area:2/1;flex-direction:row}
    article>fieldset~.pair{grid-column:2}
    article>.pair>*{justify-content:center;padding:0}
  `)}}
`;

interface MovieHass extends PlayerHass, HassServices, HassWebSocket {}

export class Movie extends BaseCard<object, MovieHass> {
  pending = false;
  draft: Levels | null = null;
  original = '';
  private viewer: string | undefined;
  private editing: Films | undefined;
  private get incompatible() {
    const key = (films: Films) => JSON.stringify([films.levels, films.lamps.map(({ id, lights }) => [id, [...lights].sort()]).sort()]);
    return !!this.editing && (!this.films || key(this.editing) !== key(this.films));
  }
  tab: Preset = 'film';
  message = '';
  private shelf = new FilmShelf(() => { if (this.isConnected) this.redraw(); });
  /** What ends hearing of a poster that is ready, or that starts. */
  private ends: (() => void)[] = [];

  constructor() {
    super();
    // Only edit the draft. Live brightness gestures send a service call on release.
    const edit = (event: Event) => {
      const bar = event.target instanceof Element && event.target.closest<HTMLElement>('[data-group]');
      if (!bar || !this.draft || this.pending) return;
      const key = bar.dataset.group!;
      const values = this.draft[this.tab];
      const show = (v: number) => {
        bar.classList.toggle('on', v > 0);
        bar.querySelector('.lvb-v')!.textContent = percent(v);
      };
      if (event instanceof PointerEvent && event.isPrimary && event.button === 0 || event instanceof KeyboardEvent && levelKey(event.key)) {
        dragLevel(bar, event, {
          onMove: show,
          onEnd: v => {
            if (v == null) this.redraw();
            else values[key] = v;
          },
        });
      }
    };
    this.shadowRoot.addEventListener('pointerdown', edit);
    this.shadowRoot.addEventListener('keydown', edit);
  }
  protected override get defaults() { return {}; }
  private get films() { return this.home.films!; }
  private get setup() { return filmSetup(this.home); }
  override get unsaved() { return !!this.draft; }
  override reset() {
    const viewer = viewerId(this.hass);
    if (this.viewer !== viewer || !this.films) {
      this.draft = null;
      this.editing = undefined;
      this.pending = false;
      this.message = '';
    }
    this.viewer = viewer;
    if (this.draft && this.incompatible) this.message = say('Settings changed elsewhere. Cancel and reopen to load them.');
    this.shelf.reset();
  }
  override signature(h: HassStates | undefined) {
    const { films, setup } = this;
    if (!films) return '';
    if (this.draft) return 'editing';
    const lamps = films.lamps.flatMap(({ lights }) => lights);
    return this.sigOf(h, [...filmPlayers(setup), films.mode, films.levels, films.script, films.saved, films.start_lights, ...lamps]) + (this.playerId ?? '');
  }
  timer?: ReturnType<typeof setInterval>;
  /** The player of the film that is on, and not of the one before while another starts. */
  get playerId() {
    const on = filmOn(this.hass, this.setup);
    return on && !starter.isOld(this.hass, on) ? on : undefined;
  }
  override start() {
    const changed = () => this.redraw();
    this.ends = [posters.listen(changed), starter.listen(changed)];
    this.afterRender();
  }
  override stop() {
    clearInterval(this.timer);
    this.shelf.reset();
    for (const end of this.ends.splice(0)) end();
  }
  override afterRender() {
    clearInterval(this.timer);
    if (this.playerId) starter.shows(this.hass, this.playerId);
    if (!this.isConnected || !this.shadowRoot.querySelector('progress')) return;
    this.tick();
    if (isRunning(this.hass, this.playerId)) this.timer = setInterval(() => this.tick(), 1000);
  }
  tick() { tickFilm(this.shadowRoot, this.hass, this.playerId); }
  private get lights() {
    const lights = filmLights(this.hass, this.films);
    return { ...lights, busy: this.pending || lights.busy };
  }
  override async onAction({ a, i }: DOMStringMap) {
    const settings = this.films.levels;
    if (this.pending) return;
    const id = this.playerId;
    if (id && !this.draft && (a === 'playback' || a === 'back' || a === 'ahead' || a === 'stop')) {
      await controlFilm(this, id, a, () => this.tick());
      return;
    }
    if (a === 'watch' && !this.draft) return this.watch(Number(i));
    const { lights } = this;
    if (a === 'toggle' && lights.saved && !lights.busy) {
      await this.call(...presetCall(this.films, lights.following ? 'manual' : 'follow'));
      return;
    }
    if (a === 'edit' && settings) {
      this.original = stateOf(this.hass, settings);
      if (isMissing(this.original)) return this.toast(say('Preset levels are unavailable'));
      this.editing = this.films;
      this.draft = this.levelsFrom(this.original);
      this.message = '';
      this.redraw();
      return;
    }
    if (this.draft) {
      if (a === 'cancel') {
        this.draft = null;
        this.editing = undefined;
        return this.redraw();
      }
      if (!settings || this.incompatible) return;
      if (a === 'film' || a === 'intermission') this.tab = a;
      if (a === 'save') {
        if (this.original !== stateOf(this.hass, settings)) {
          this.message = say('Settings changed elsewhere. Cancel and reopen to load them.');
          this.redraw();
          return;
        }
        const value = JSON.stringify(this.draft);
        const limit = Math.min(255, Number(attrOf(this.hass, settings, 'max')) || 255);
        if (value.length > limit) {
          this.message = say('Presets need {size} characters. The helper holds {limit}.', { size: value.length, limit });
          return this.redraw();
        }
        this.pending = true;
        this.redraw();
        const draft = this.draft;
        const ok = await this.call('input_text', 'set_value', { entity_id: settings, value });
        if (draft !== this.draft) return;
        this.pending = false;
        if (ok) this.draft = null;
        else this.message = say('Could not save. Try again.');
        this.redraw();
        if (ok) this.toast(say('Presets saved'));
        return;
      }
      this.redraw();
      return;
    }
    if (a === 'start-lights' && this.startLights) {
      await this.call('input_boolean', this.startLights === 'on' ? 'turn_off' : 'turn_on', { entity_id: this.films.start_lights });
      return;
    }
    if (isPreset(a) && canSet(lights, a)) await this.set(a);
  }
  private async set(preset: Parameters<typeof presetCall>[1]) {
    this.pending = true;
    this.redraw();
    try {
      await this.call(...presetCall(this.films, preset));
    } finally {
      this.pending = false;
      this.redraw();
    }
  }
  /** Whether what is started here gets the lights for a film: "on", "off", or nothing for a home without that switch. */
  private get startLights() {
    const { start_lights: id } = this.films, state = stateOf(this.hass, id);
    return id && !isMissing(state) && this.lights.any ? state : undefined;
  }
  /** A tap on a poster starts it on the TV. Another tap on it does nothing until it is there, and one on another poster starts that instead. */
  private async watch(i: number) {
    const { hass, setup, shelf: { items: { [i]: item }, settles } } = this;
    if (!hass || !item || settles || item.media_content_id === starter.starting(hass) || !canStart(hass, setup, item)) return;
    const wantsLights = () => this.startLights === 'on' && this.lights.on !== 'film' && canSet(this.lights, 'film');
    const byScript = !!scriptStart(hass, setup, item), { title } = item;
    const signal = homeStore.operationSignal;
    const started = await starter.start(hass, setup, item, wantsLights() ? this.films.script : undefined, signal);
    // Something else was tapped meanwhile, or the home has other settings by now.
    if (started === undefined || signal.aborted || !this.home.films) return;
    this.toast(started ? say('{title} starts on {tv}', { title, tv: filmTv(this.home)?.name ?? say('TV') }) : say('Could not start {title}', { title }));
    // The home's own script for starting has seen to the lights as well.
    if (started && !byScript && wantsLights()) await this.set('film');
  }
  /** The levels kept in the helper. A lamp it doesn't have yet gets the ones of the settings. */
  private levelsFrom(text: string): Levels {
    let kept: unknown;
    try { kept = JSON.parse(text); } catch { /* nothing kept yet */ }
    const of = (preset: Preset) => {
      const values = fields(fields(kept)[preset]);
      return Object.fromEntries(this.films.lamps.map((lamp) => {
        const value = values[lamp.id];
        return [lamp.id, typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 ? value : lamp[preset]];
      }));
    };
    return { film: of('film'), intermission: of('intermission') };
  }
  level({ lights: ids }: Group) {
    if (ids.some(id => !['on','off'].includes(stateOf(this.hass,id)))) return null;
    const total = ids.reduce((sum, id) => sum + (stateOf(this.hass,id) === 'on'
      ? Number(attrOf(this.hass, id, 'brightness') ?? 255) : 0), 0);
    return clamp(Math.round(total / ids.length / 2.55), 0, 100);
  }
  override render() {
    const { films } = this;
    if (!films) return html`<main><article>${say('This home has no settings for films')}</article></main>`;
    return html`<main><article>${this.draft ? this.editor(this.editing!.lamps, this.draft[this.tab]) : this.menu(films)}</article></main>`;
  }

  /** The two presets, a bar for each group of lamps. */
  private editor(groups: readonly Group[], values: Record<string, number>) {
    const tabs = (['film', 'intermission'] as const).map((key) =>
      html`<button data-a=${key} aria-pressed=${this.tab === key}>${say(PRESETS[key][0])}</button>`);
    const bars = groups.map(({ id, name, icon = 'mdi:lightbulb' }) => levelBarHtml({
      name, icon, level: values[id]!, on: values[id]! > 0, value: percent(values[id]!),
      attrs: { 'data-group': id },
    }));
    return html`<header><h2>${say('Preset brightness')}</h2><span>${say('0% turns a light off')}</span></header>
      <nav class="pick pair">${tabs}</nav>
      <fieldset ?inert=${this.pending}>${bars}</fieldset>
      <nav class="btns pair"><button class="btn" data-a="cancel">${say('Cancel')}</button><button class="btn go" data-a="save" ?disabled=${
        this.pending || this.incompatible}>${
        say(this.pending ? 'Saving…' : 'Save both')}</button></nav>
      <footer role="status">${this.message || say('Saving updates both presets without changing the lights.')}</footer>`;
  }

  /** What stands in the way, or what is going on. */
  private status(films: Films) {
    if (!this.lights.any) return this.home.rooms.find(({ id }) => id === films.room)?.name ?? '';
    if (!['on', 'off'].includes(stateOf(this.hass, films.script))) return say('Lighting script unavailable');
    const { busy, ready, saved } = this.lights;
    if (busy) return say('Changing lights…');
    if (!ready) return say('A light is unavailable');
    return saved ? say('Restore brings the lights back') : this.home.rooms.find(({ id }) => id === films.room)?.name ?? '';
  }

  /** The home's drawing of the room, its lamps glowing as they do, or a bar for each group. */
  private picture({ artwork, lamps }: Films, levels: (number | null)[]) {
    if (!artwork) {
      return html`<div class="bars"><small>${say('The lights now')}</small>${lamps.map(({ name, icon = 'mdi:lightbulb' }, i) => {
        const level = levels[i];
        return html`<span>${haIcon(icon)}${name}<i style="--p:${level ?? 0}%"></i><b>${level == null ? '–' : level ? percent(level) : say('Off')}</b></span>`;
      })}</div>`;
    }
    const vars = lamps.map(({ id }, i) => {
      const part = (levels[i] ?? 0) / 100;
      return `--${id}glow:${Math.sqrt(part)};--${id}lit:${Math.min(1, Math.sqrt(part * 2))}`;
    });
    return html`<div class="scene" style=${vars.join(';')}>${raw(artwork)}</div>`;
  }

  /** Why no film is here. With lights in the menu only when one plays and the TV doesn't show it: else there is nothing to explain. */
  private whyNone(lights: boolean) {
    const { why } = readFilm(this.hass, this.setup);
    return why && (!lights || ['tv-off', 'tv-other', 'left'].includes(why)) ? html`<p class="none">${noFilmText(this.hass, this.setup)}</p>` : '';
  }

  /** The film or the room, and what to do with the lights. They can follow the player once a preset is on. */
  private menu(films: Films) {
    const { setup, lights, playerId, shelf } = this;
    const levels = films.lamps.map((group) => this.level(group));
    // Nothing scrolls on a wall panel: there the posters have the place of the drawing, until the lights are set and nothing starts.
    const wide = this.hasAttribute('wide'), browse = !playerId && (!(wide && lights.saved) || !!starter.starting(this.hass));
    if (browse) shelf.connect(this.hass, setup);
    const posters = browse ? shelfHtml(this.hass, setup, shelf, starter.starting(this.hass)) : '';
    const row = (act: string, name: string, on: boolean, busy = false) => html`<button class="row ${act === 'toggle' ? 'follow' : act}" data-a=${act}
      role="switch" aria-checked=${on} ?disabled=${busy}>${name} ${haIcon(`mdi:toggle-switch${on ? '' : '-off-outline'}`)}</button>`;
    return html`<header>
        <h2>${haIcon('mdi:movie-open-outline')}${films.name ?? say('Movie night')}</h2><span role="status">${this.status(films)}</span>
      </header>
      ${filmHtml(this.hass, setup, playerId) || (lights.any && !(wide && posters) ? this.picture(films, levels) : '')}
      ${this.whyNone(lights.any)}
      ${lights.any ? html`<nav class="btns">${presetsHtml(lights, (preset) => ({ 'data-a': preset }))}</nav>` : ''}
      ${lights.saved && films.mode && !(wide && posters)
        ? row('toggle', say('Follow {name}', { name: filmModule(setup).name }), lights.following, lights.busy) : ''}
      ${posters && this.startLights ? row('start-lights', say('Automatic film lights'), this.startLights === 'on') : ''}
      ${posters}
      ${films.levels ? html`<button class="btn quiet edit" data-a="edit">${haIcon('mdi:tune')}${say('Edit presets')}</button>` : ''}`;
  }

  static override styles = panelCss + levelBarRowCss + `
    ${filmCss}
    ${shelfCss}
    .bars{display:grid;gap:${px(10)};margin-top:${px(16)}}
    .bars span{display:grid;grid-template-columns:${px(24)} minmax(${px(80)},auto) 1fr minmax(${px(38)},auto);align-items:center;
        gap:${px(12)};font-size:${TYPE.words};
        --mdc-icon-size:${px(20)}}
    .bars ha-icon{color:${SOFT}}
    .bars b{font-size:${TYPE.small};font-weight:600;text-align:right}
    .bars i{height:${px(8)};border-radius:${px(4)};background:linear-gradient(90deg,#ffb95e var(--p),#ffffff24 var(--p))}
    .row[role=switch]{display:flex;align-items:center;justify-content:space-between;min-height:${px(44)};font-size:${TYPE.words};--mdc-icon-size:${px(34)}}
    .row[aria-checked=true] ha-icon{color:${SKY}}
    .edit{display:flex;margin:${px(6)} auto 0}
    .none{margin:${px(14)} 0 0;font-size:${TYPE.words};line-height:1.45;color:${SOFT}}
    .pair{margin-top:${px(12)}}
    fieldset{display:grid;gap:${px(8)};border:0;padding:0;margin:${px(12)} 0 0;min-width:0}
    :host([embedded]) .scene{margin-top:${px(12)}}
    article>nav{margin-top:${px(16)}}
    :host([embedded]) article>header{padding-right:var(--close,0)}
    :host([embedded]) footer{margin-top:${px(12)}}
    :host([buttons-first]) article{display:flex;flex-direction:column}
    :host([buttons-first]) :is(.scene,.bars,.film){order:1}
    :host([buttons-first]) .edit{order:2}
    .scene{margin-top:${px(20)}}
    svg{width:100%;display:block;border-radius:${px(12)}}
    footer{justify-content:center;text-align:center;margin-top:${px(16)};line-height:1.45}
    ${wideCss}
  `;
}
