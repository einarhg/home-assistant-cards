import type { HassState, ServiceData } from '../src/core/ha.ts';
import { SETTINGS_KEY, SETTINGS_PAGE } from '../src/home/store.ts';
import { changes, elementsOf } from './changes.ts';

export type States = Record<string, HassState | undefined>;
export type Config = Record<string, unknown>;
export type Use = 'click' | 'hold' | 'slide';
export interface Prep {
  wait?: number;
  /** Waits until this is there, also inside of a card in the card. */
  until?: string;
  click?: string;
  hold?: string;
  /** A list, and what is chosen in it. */
  pick?: { from: string; value: string };
}
export interface Extra {
  ws?: Record<string, unknown>;
  subscribe?: Record<string, unknown>;
  entities?: Config;
  devices?: Config;
  areas?: Config;
  config?: Config;
  user?: Config;
  locale?: Config;
  /** The home's settings. The runner fills them in. */
  settings?: unknown;
}
interface Query {
  type: string;
  url_path?: string;
  config?: Record<string, unknown>;
  domain?: string;
  service?: string;
  service_data?: ServiceData;
  forecast_type?: string;
  media_content_id?: string;
  path?: string;
  entity_ids?: string[];
}
export interface ClickOptions {
  how?: Use | undefined;
  wait?: number | undefined;
  dom?: boolean;
  once?: boolean;
}

declare global {
  interface Window {
    /** Who hears of new states without a card (`subscribe_entities`). */
    feeds: Set<(states: States) => void>;
    mountNo: number;
    settings: unknown;
    confirmAnswer: boolean;
    calls: string[];
    events: string[];
    makeHass: typeof makeHass;
    changeHome: typeof changeHome;
    mount: typeof mount;
    htmlOf: typeof htmlOf;
    labels(selector: string): string[];
    clickTest: typeof clickTest;
    testCard: typeof testCard;
    testElement: typeof testElement;
  }
  interface WindowEventMap {
    'hass-more-info': CustomEvent<{ entityId: string }>;
  }
}

// Stand-in for HA's <ha-icon>: a faint square of the icon's size, so layouts match HA's. tools/pictures.mts brings real ones.
if (!customElements.get('ha-icon')) customElements.define('ha-icon', class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML =
      '<style>:host{display:inline-block;width:var(--mdc-icon-size,24px);height:var(--mdc-icon-size,24px);border-radius:25%;background:currentColor;opacity:.35}</style>';
  }
});


// A fake `hass` object: the states from the test fixture, and service calls recorded instead of sent.
// `extra` (a scenario's `hass`) may add: entities (the entity registry), devices, areas, config
// (e.g. latitude), ws (answers to callWS: by "domain.service type" or "domain.service" for
// call_service messages, by "type media_content_id" for the media browser, else by message type), subscribe (a message sent once to subscribeMessage, by type, or "type forecast_type").
// Calls from a card of an earlier mount (a timer that fires late) are not recorded.
window.calls = [];
window.events = [];
window.feeds = new Set();
window.mountNo = 0;
window.settings = undefined; // the home of the mounted card
function makeHass(states: States, extra: Extra = {}) {
  const no = window.mountNo;
  const ws = extra.ws || {};
  let settings = extra.settings ?? window.settings;
  const answer = (msg: Query) => {
    if (msg.type === 'lovelace/config/save' && msg.url_path === SETTINGS_PAGE) settings = msg.config?.[SETTINGS_KEY];
    if (msg.type === 'lovelace/config' && msg.url_path === SETTINGS_PAGE) return { [SETTINGS_KEY]: settings };
    if (msg.type === 'auth/sign_path') return { path: `${msg.path}?authSig=test` };
    const sd = msg.service_data || {};
    const keys = msg.type === 'call_service' ? [`${msg.domain}.${msg.service} ${sd.type || sd.media_type || ''}`.trim(), `${msg.domain}.${msg.service}`] : [];
    if (msg.media_content_id) keys.push(`${msg.type} ${msg.media_content_id}`);
    const key = keys.concat(msg.type).find((k) => ws[k] != null);
    return key ? ws[key] : {};
  };
  return {
    states,
    callService: (domain: string, service: string, data: ServiceData) => {
      if (no === window.mountNo) window.calls.push(`${domain}.${service} ${JSON.stringify(data)}`);
      return Promise.resolve();
    },
    callWS: (msg: Query) => Promise.resolve(answer(msg)),
    connection: {
      subscribeMessage: (cb: (message: unknown) => void, msg: Query) => {
        if (msg.type === 'subscribe_entities') {
          const feed = (states: States) => cb({ a: Object.fromEntries((msg.entity_ids ?? []).map((id) => [id, { s: states[id]?.state ?? 'unavailable', a: states[id]?.attributes ?? {} }])) });
          window.feeds.add(feed);
          queueMicrotask(() => feed(states)); // before any newer ones, as Home Assistant does
          return Promise.resolve(() => { window.feeds.delete(feed); });
        }
        const sub = extra.subscribe || {};
        const reply = sub[`${msg.type} ${msg.forecast_type || ''}`.trim()] || sub[msg.type];
        if (reply) setTimeout(() => cb(reply), 0);
        return Promise.resolve(() => {});
      },
      subscribeEvents: () => Promise.resolve(() => {}),
    },
    hassUrl: (path: string) => location.origin + path,
    locale: { language: 'en', time_format: '24', ...(extra.locale) },
    language: 'en',
    themes: { darkMode: true },
    ...(extra.entities ? { entities: extra.entities } : {}),
    ...(extra.devices ? { devices: extra.devices } : {}),
    ...(extra.areas ? { areas: extra.areas } : {}),
    ...(extra.config ? { config: extra.config } : {}),
    ...(extra.user ? { user: extra.user } : {}),
  };
}
window.makeHass = makeHass;
window.addEventListener('hass-more-info', (e) => window.events.push(`more-info ${e.detail.entityId}`));
window.addEventListener('hass-toggle-menu', () => window.events.push('menu'));
window.addEventListener('location-changed', () => window.events.push(`navigate ${location.pathname}`));
// confirm() dialogs are recorded; the first is cancelled and the second accepted (see clickTest).
window.confirm = (text) => {
  window.events.push(`confirm "${text}" (${window.confirmAnswer ? 'OK' : 'cancel'})`);
  return !!window.confirmAnswer;
};

const tick = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Two rendered frames.
const frames = () => new Promise<number>((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
// Waits until the browser has laid the card out and told its ResizeObservers (cards that draw
// for their size do it then), or 2 s.
const laidOut = (el: Element) => new Promise<void>((r) => {
  const ro = new ResizeObserver(() => { ro.disconnect(); r(); });
  ro.observe(el);
  setTimeout(r, 2000);
});

// Puts a fresh card on the page, then runs the scenario's `prep` steps (see run.mts).
function isTestCard(card: HTMLElement): card is HTMLElement & {
  setConfig(config: Config): void;
  hass: ReturnType<typeof makeHass>;
} {
  return 'setConfig' in card && typeof card.setConfig === 'function';
}

function testCard() {
  const card = document.body.firstElementChild;
  if (!(card instanceof HTMLElement) || !isTestCard(card) || !card.shadowRoot ||
    !('config' in card) || typeof card.config !== 'object' || card.config === null) {
    throw new Error('No configured test card');
  }
  if (!card.hass) throw new Error('No fake Home Assistant state on test card');
  const config: Config = Object.fromEntries(Object.entries(card.config));
  return { card, root: card.shadowRoot, config };
}
window.testCard = testCard;

function testElement<T extends Element>(root: ParentNode, selector: string, kind: { new(): T }): T {
  const element = root.querySelector(selector);
  if (!(element instanceof kind)) throw new Error(`Missing ${selector}`);
  return element;
}
window.testElement = testElement;

/** Somebody edits the home's settings while the card is open. `path` leads to what changes, like rooms.hallway.name. */
async function changeHome(changes: Record<string, unknown>) {
  const { card } = testCard();
  const settings = structuredClone(window.settings) as Config;
  for (const [path, value] of Object.entries(changes)) {
    const keys = path.split('.');
    const last = keys.pop()!;
    const place = keys.reduce((at, key) => at[key] as Config, settings);
    if (value === null) delete place[last];
    else place[last] = value;
  }
  window.settings = settings;
  card.hass = window.makeHass(card.hass.states, card.hass.user ? { user: card.hass.user } : {});
  await tick(30);
}
window.changeHome = changeHome;

/** A page that nobody sees: what is copied there doesn't come to life. */
const elsewhere = document.implementation.createHTMLDocument('');
const placeOf = (name: string) => (name === 'id' ? 0 : name === 'class' ? 1 : 2);
/** A card's HTML, however its template is written: without the comments by which lit-html finds its way, and with each element's attributes in one order. */
function htmlOf(root: ShadowRoot) {
  const copy = elsewhere.createElement('div');
  copy.append(...Array.from(root.childNodes, (node) => elsewhere.importNode(node, true)));
  const comments = elsewhere.createNodeIterator(copy, NodeFilter.SHOW_COMMENT);
  for (let comment = comments.nextNode(); comment; comment = comments.nextNode()) (comment as Comment).remove();
  for (const el of copy.querySelectorAll('*')) {
    const attributes = [...el.attributes].sort((a, b) => placeOf(a.name) - placeOf(b.name) || (a.name < b.name ? -1 : 1));
    for (const attribute of attributes) el.setAttributeNode(el.removeAttributeNode(attribute));
  }
  // How far a button takes a tap beside it goes by the size of the letters around it, which isn't the same on every computer.
  // The same goes for how the names of the rooms make room for each other.
  for (const el of copy.querySelectorAll('[data-reach]')) el.removeAttribute('data-reach');
  copy.querySelector('style.measured')?.remove();
  // What a browser makes of a picture isn't the same everywhere.
  return copy.innerHTML.replace(/"data:image\/jpeg;base64,[^"]+"/g, '"data:image/jpeg"');
}
window.htmlOf = htmlOf;

/** The first match in a card, or in a card inside of it. */
const within = (root: ParentNode, selector: string): Element | null => root.querySelector(selector)
  ?? [...root.querySelectorAll('*')].reduce<Element | null>((found, el) => found ?? (el.shadowRoot && within(el.shadowRoot, selector)), null);

async function mount(tag: string, config: Config, states: States, extra?: Extra, prep?: Prep[]) {
  document.body.innerHTML = '';
  window.scrollTo(0, 0); // where the test before it had scrolled to
  window.mountNo++;
  window.settings = extra?.settings;
  localStorage.clear(); // the settings the browser kept: a scenario must not depend on the one before it
  window.calls = [];
  window.events = [];
  history.replaceState(null, '', '/harness.html'); // a card before this one may have opened a tab or another page
  await customElements.whenDefined(tag);
  const card = document.createElement(tag);
  if (!isTestCard(card)) throw new Error(`Missing setConfig on ${tag}`);
  // Home Assistant owns this property on dashboard cards, including outside preview mode.
  Object.assign(card, { preview: false });
  card.setConfig(config);
  card.hass = window.makeHass(states, extra);
  document.body.appendChild(card);
  await laidOut(card);
  await frames();
  await tick(30);
  const root = card.shadowRoot;
  if (!root) throw new Error(`Missing shadow root on ${tag}`);
  for (const step of prep || []) {
    if (step.wait) await tick(step.wait);
    if (step.until) for (let n = 0; n < 400 && !within(root, step.until); n++) await tick(25);
    if (step.pick) {
      const list = root.querySelector<HTMLSelectElement>(step.pick.from);
      if (!list) throw new Error(`prep: nothing matches ${step.pick.from}`);
      list.value = step.pick.value;
      list.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      list.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
      await frames();
      await tick(30);
    }
    const how = step.click ? 'click' : step.hold ? 'hold' : null;
    const selector = step.click || step.hold;
    if (!how || !selector) continue;
    const el = root.querySelector(selector);
    if (!el) throw new Error(`prep: nothing matches ${selector}`);
    await use(el, how);
    await frames();
    await tick(30);
  }
  window.calls = [];
  window.events = [];
  return htmlOf(root);
}
window.mount = mount;

// A control's label: its data attributes (a, e, v, n first), or its tag and class when it has none.
const describe = (el: Element) => {
  const dataset = el instanceof HTMLElement || el instanceof SVGElement ? el.dataset : {};
  const keys = ['a', 'e', 'v', 'n'].filter((k) => dataset[k] != null);
  Object.keys(dataset).sort().forEach((k) => keys.includes(k) || k === 'reach' || keys.push(k));
  const name = (k: string) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  let attrs = keys.map((k) => `data-${name(k)}=${dataset[k]}`).join(' ');
  const cls = el.getAttribute('class');
  if (!attrs) attrs = el.tagName.toLowerCase() + (cls ? '.' + cls.trim().split(/\s+/).join('.') : '');
  if (el.classList.contains('hit')) attrs = 'drag ' + attrs;
  return `${attrs} "${(el.textContent ?? '').replace(/\s+/g, ' ').trim()}"`;
};

// Drags along a thermostat ring (an SVG path with class "hit"): from its middle to three quarters along.
const drag = (path: SVGGeometryElement) => {
  const len = path.getTotalLength();
  const at = (f: number) => {
    const p = path.getPointAtLength(len * f);
    const m = path.getScreenCTM();
    if (!m) throw new Error('Thermostat ring has no screen transform');
    return { clientX: m.a * p.x + m.c * p.y + m.e, clientY: m.b * p.x + m.d * p.y + m.f };
  };
  const fire = (type: string, pt: Pick<PointerEventInit, 'clientX' | 'clientY'>) =>
    path.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 1, isPrimary: true, ...pt }));
  fire('pointerdown', at(0.5));
  fire('pointermove', at(0.75));
  fire('pointerup', at(0.75));
};

// A pointer event at a point of an element (x, y: fractions of its box).
const point = (el: Element, type: string, x: number, y: number) => {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y }));
};

// Uses one control the way a person would: picks another option in a list, moves a slider,
// drags a ring, or clicks. `how` 'hold' presses for 650 ms and lets go; 'slide' presses at a
// third of its width, moves to two thirds and lets go. Both end with the click a browser sends.
const use = async (el: Element, how: Use = 'click') => {
  if (how === 'hold') {
    point(el, 'pointerdown', 0.5, 0.5);
    await tick(650);
    point(el, 'pointerup', 0.5, 0.5);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    return 'held';
  }
  if (how === 'slide') {
    point(el, 'pointerdown', 0.33, 0.5);
    point(el, 'pointermove', 0.5, 0.5);
    point(el, 'pointermove', 0.67, 0.5);
    point(el, 'pointerup', 0.67, 0.5);
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    return 'slid';
  }
  if (el instanceof HTMLSelectElement) {
    const opts = [...el.options].filter((o) => !o.disabled && !o.selected);
    const opt = opts[opts.length - 1];
    if (!opt) return 'no option to pick';
    el.value = opt.value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return `picked ${opt.value}`;
  }
  if (el instanceof HTMLInputElement && el.type === 'range') {
    el.value = '37';
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return 'slid to 37';
  }
  if (el.classList.contains('hit')) {
    if (!(el instanceof SVGGeometryElement)) throw new Error('Thermostat ring is not SVG geometry');
    drag(el);
    return '';
  }
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
  return '';
};

// Mounts the card, uses the index-th control (`selector`, by default anything with data-a) twice,
// and says what happened each time. `opt` may add: how ('hold' or 'slide', see use), wait (ms to
// wait after each use, for delayed calls), dom (add which elements each use changed).
// The labels of the mounted card's controls (to tap each distinct control once).
function mountedRoot(): ShadowRoot {
  const root = document.body.firstElementChild?.shadowRoot;
  if (!root) throw new Error('No mounted card');
  return root;
}
window.labels = (selector) => [...mountedRoot().querySelectorAll(selector)].map(describe);

async function clickTest(
  tag: string, config: Config, states: States, index: number, selector = '[data-a]',
  extra?: Extra, prep?: Prep[], opt: ClickOptions = {},
) {
  await mount(tag, config, states, extra, prep);
  const root = mountedRoot();
  const selected = root.querySelectorAll(selector)[index];
  if (!selected) throw new Error('Missing control ' + selector + ' at index ' + index);
  const label = (opt.how ? `${opt.how} ` : '') + describe(selected);
  const taps = [];
  for (let n = 0; n < (opt.once ? 1 : 2); n++) {
    const el = root.querySelectorAll(selector)[index];
    if (!el) { taps.push('button gone'); break; }
    const before = { text: (el.textContent ?? '').replace(/\s+/g, ' ').trim(), cls: el.getAttribute('class'), status: root.querySelector('.st')?.textContent };
    const shown = elementsOf(htmlOf(root));
    window.calls = [];
    window.events = [];
    window.confirmAnswer = n === 1;
    const how = await use(el, opt.how);
    await frames();
    // Wait for the shared thermostat to submit a burst of +/- taps.
    const step = el.matches('[data-a="tstep"],[data-act="temp"],[data-act="plus"],[data-act="minus"]');
    await tick(20 + (opt.wait ?? (step ? 450 : 0)));
    const after = root.querySelectorAll(selector)[index];
    const out = [...(how ? [how] : []), ...window.calls.map((c) => `call ${c}`), ...window.events];
    const toast = root.querySelector('.toast.on, .toast.show');
    if (toast) out.push(`toast "${toast.textContent}"`);
    const status = root.querySelector('.st')?.textContent;
    if (status !== before.status) out.push(`status "${status}"`);
    if (after) {
      const text = (after.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text !== before.text) out.push(`button text "${text}"`);
      if (after.getAttribute('class') !== before.cls) out.push(`button class "${after.getAttribute('class')}"`);
    }
    if (root.querySelector('.zoom')) out.push('map enlarged');
    const lib = document.querySelectorAll('home-music-library');
    if (lib[0]) out.push(`music library open (${lib.length}) for ${'entity' in lib[0] ? lib[0].entity : undefined}`);
    const changed = changes(shown, elementsOf(htmlOf(root)));
    if (changed && opt.dom) out.push(changed);
    else if (changed && !out.length) out.push('only the screen changed');
    taps.push(out.join('; ') || 'nothing');
  }
  return { label, taps };
}
window.clickTest = clickTest;
