// A view of the Home Map with no controls for devices. Settings supplies the home, the floor and any simulated light levels.
import { stateObj } from '../../core/ha.ts';
import { sceneOf } from '../../features/floorplan/outside/backdrop.ts';
import { readOutside } from '../../features/floorplan/outside/outside.ts';
import type { Picture } from '../../features/setup/preview.ts';
import { draw, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { NAVY, SKY, TEXT } from '../../ui/styles.ts';
import { still } from '../../ui/still.ts';
import { GlowPart } from './glow-part.ts';
import { LabelFit } from './label-fit.ts';
import { MapPart } from './map-part.ts';
import { PlanModel } from './model.ts';
import type { MapHass } from './model.ts';
import { planCss, fixturesCss, liveCss } from './plan-styles.ts';
import { colourFloor } from './sky-part.ts';

const css = `${planCss}${fixturesCss}${liveCss}
  :host{display:block;overflow:hidden;position:relative;container-type:inline-size}
  .viewport{margin:auto;overflow:hidden;position:relative;max-width:100%}
  .plan{overflow:visible;transform:none}
  .rchip .ck,.rchip .v,.rchip .dot{display:none!important}
  .rchip .n{font-family:inherit}
  .strip-tap{display:none}
  .live .lm,.curt :is(.cloth,.fold){transition:none}
  .rchip:focus-visible,.link:focus-visible{outline:3px solid ${SKY}}
  .link{display:grid;place-items:center;min-width:36px;height:36px;background:none;border:none;color:${TEXT};padding:0;cursor:pointer}
  .link ha-icon{display:grid;place-items:center;--mdc-icon-size:15px;padding:3px;background:${NAVY};border-radius:50%;border:2px dashed ${TEXT}}
  .link[aria-pressed=true] ha-icon{color:${NAVY};background:${SKY};border:2px solid ${SKY}}
  .link:hover ha-icon{box-shadow:0 0 0 5px #85d7ff4d}
  .map .floor:hover{fill:#8bcfff25}
  .over .rchip{max-width:80%}
  .plan.still *{pointer-events:none;cursor:default}
  @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  :host([still]) *{animation:none!important;transition:none!important}
`;

export class PlanPreview extends HTMLElement {
  declare readonly shadowRoot: ShadowRoot;
  model!: PlanModel;
  private map: MapPart;
  readonly glow: GlowPart;
  private fit: LabelFit;
  private current?: Picture;
  /** In the next frame: what is in it can give it another size at once, which a browser reports as an error. */
  private observer = new ResizeObserver(() => { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.size()); });
  private frame = 0;
  get hass() { return this.model.hass; }
  get floor() { return this.model.floor; }
  get home() { return this.model.home; }

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.map = new MapPart(this.shadowRoot, () => {});
    this.fit = new LabelFit(this.shadowRoot);
    this.glow = new GlowPart(this);
    this.shadowRoot.addEventListener('click', event => this.pick(event));
    this.shadowRoot.addEventListener('keydown', event => {
      if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLDivElement) {
        event.preventDefault();
        this.pick(event);
      }
    });
  }

  connectedCallback() { this.observer.observe(this); }
  disconnectedCallback() { this.observer.disconnect(); cancelAnimationFrame(this.frame); this.map.reset(); }

  private pick(event: Event) {
    if (!(event.target instanceof Element)) return;
    const target = event.target.closest<HTMLElement>('[data-room],[data-lamp]');
    if (!target) return;
    const { room, lamp } = target.dataset;
    if (room) this.current?.open?.(this.floor.rooms[Number(room)]!.id);
    if (lamp) this.current?.toggle?.(lamp);
  }

  private size() {
    const plan = this.shadowRoot.getElementById('plan');
    if (!plan?.clientWidth) return;
    const scale = String(plan.clientWidth / this.floor.view.w);
    plan.style.setProperty('--k', scale);
    if (this.current?.open) this.fit.onPlan(this.model, scale, false);
  }

  set picture(picture: Picture) {
    const { home, floor, hass, open, room, toggle, linked, moving = false } = picture;
    // Only the states go into the simulation. No service or history request is passed on to Home Assistant.
    const readOnly: MapHass = { states: hass.states ?? {}, callService: () => {}, callWS: async () => ({}) };
    if ('config' in hass && hass.config) readOnly.config = hass.config;
    const { current } = this;
    const changed = floor !== current?.floor || room !== current?.room || !!open !== !!current?.open || moving !== !!current?.moving;
    // The same plan with something in another place is only changed: a picture of the light that is built anew is empty until it has loaded.
    const same = !!current && floor.id === current.floor.id && room?.id === current.room?.id && !!open === !!current.open;
    this.current = picture;
    this.toggleAttribute('still', still(this));
    this.model = new PlanModel(readOnly, home, floor, false);
    const { view } = floor;
    if (changed) {
      const xs = room?.outline.map(([x]) => x), ys = room?.outline.map(([, y]) => y);
      const inset = floor.unitsPerMetre * .32;
      const x = xs ? Math.min(...xs) - inset : view.x, y = ys ? Math.min(...ys) - inset : view.y;
      const w = xs ? Math.max(...xs) + inset - x : view.w, h = ys ? Math.max(...ys) + inset - y : view.h;
      const style = `width:${view.w / w * 100}%;height:${view.h / h * 100}%;left:${(view.x - x) / w * 100}%;top:${(view.y - y) / h * 100}%`;
      const size = `aspect-ratio:${w}/${h};width:min(100%,var(--preview-width,calc(var(--height,48dvh) * ${w / h})))`;
      draw(html`<style>${css}</style><div class="viewport" style=${size}>
        <div class="plan" id="plan" style=${style}></div></div>`, this.shadowRoot);
      this.map.build(this.model, { over: open ? 'rooms' : 'nothing', anew: !same });
      if (!same) this.glow.reset();
      else if (!moving) this.glow.moved();
    }
    // Where something was moved, the light follows without a fade: two that overlap are darker than either.
    this.glow.live = changed && same;
    const plan = this.shadowRoot.getElementById('plan')!;
    plan.classList.toggle('still', !open && !toggle);
    if (!open) {
      const pins = toggle && room ? room.lamps.map(({ name, lights, x, y }) => {
        const goes = linked?.has(lights.join()) ?? false;
        return html`<button class="link" data-lamp=${lights.join()} aria-label=${name} aria-pressed=${goes} style=${this.model.planStyle(x, y)}>
          ${haIcon(goes ? 'mdi:check' : 'mdi:lightbulb-outline')}</button>`;
      }) : '';
      draw(html`${pins}`, this.shadowRoot.getElementById('over')!);
    }
    const lamps = this.map.draw(this.model, 'light', undefined, true);
    if (!moving) this.glow.setLamps(lamps);
    this.map.drawTvs(this.model);
    const now = Date.now(), outside = readOutside(stateObj(hass, home.sun), stateObj(hass, home.weather), [], now);
    const scene = sceneOf(outside, [this.clientWidth, this.clientHeight], now, readOnly.config ?? {},
      { north: floor.north, turned: false }, home.backgroundStyle);
    colourFloor(this, scene.look);
    if (!moving) this.glow.drawSun();
    this.size();
  }
}
