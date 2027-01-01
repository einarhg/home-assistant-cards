// What a real device does while device.mts measures: the runner (`/`) opens one case after the other in a frame over the whole screen and sends
// what each took. It goes on where it was, so a screen that went dark costs one case.

import type { Config, Extra, Prep, States } from './harness.ts';

export interface Case { id: string; build: string; card: string; profile: string; kind: 'start' | 'use' | 'touch' | 'soak' }
type Mount = [tag: string, config: Config, states: States, extra: Extra, prep: Prep[]];
interface Setup { case: Case; mount: Mount; time: string; ready: string; rounds: number }
/** By what it is of, each time in milliseconds. */
type Times = Record<string, number[]>;
declare global { interface Window { setup?: Setup } }

const wait = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });
const frame = () => new Promise<number>((resolve) => { requestAnimationFrame(resolve); });
/** What was changed before is on the screen: a task after the frame that drew it. */
const drawn = async () => {
  await frame();
  await new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = resolve;
    port2.postMessage(0);
  });
  return performance.now();
};
const post = (path: string, body: unknown) => fetch(path, { method: 'POST', body: JSON.stringify(body) });
const own = window.location;

// --- One case ------------------------------------------------------------------------------------------------------

/** The fixture's moment, from which the clock goes on. */
function startClock(time: string) {
  const Real = Date, shift = Real.parse(time) - Real.now();
  window.Date = class extends Real {
    constructor(...at: [] | [number | string | Date]) { super(...(at.length ? at : [Real.now() + shift]) as [number]); }
    static override now() { return Real.now() + shift; }
  } as DateConstructor;
}

/** From `act` until what it changed is drawn. `seen`: the change is there. */
async function timed(root: ShadowRoot, seen: () => unknown, act: () => void) {
  const from = performance.now();
  let watch: MutationObserver | undefined, late: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>((resolve, reject) => {
      const look = () => { if (seen()) resolve(); };
      watch = new MutationObserver(look);
      watch.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
      late = setTimeout(() => reject(new Error('nothing changed')), 5000);
      act();
      look();
    });
    return await drawn() - from;
  } finally {
    watch?.disconnect();
    clearTimeout(late);
  }
}

const at = (type: string, { left, top, width, height }: DOMRect, x: number) =>
  new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 1, isPrimary: true, clientX: left + width * x, clientY: top + height * 0.5 });
function tap(el: Element) {
  const box = el.getBoundingClientRect();
  el.dispatchEvent(at('pointerdown', box, 0.5));
  el.dispatchEvent(at('pointerup', box, 0.5));
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));
}

/** Everyday use of a mounted card, as fast as its answers allow. */
async function use(card: string, rounds: number): Promise<Times> {
  const { root, card: el } = window.testCard(), times: Times = { open: [], tap: [], slide: [], update: [], frames: [] };
  const find = (selector: string) => {
    const found = root.querySelector(selector);
    if (!found) throw new Error(`nothing matches ${selector}`);
    return found;
  };
  const note = async (what: string, seen: () => unknown, act: () => void) => { times[what]!.push(await timed(root, seen, act)); };
  const drag = async (selector: string) => {
    const level = () => find(selector).getAttribute('style'), box = find(selector).getBoundingClientRect();
    find(selector).dispatchEvent(at('pointerdown', box, 0.2));
    for (const x of [0.35, 0.5, 0.65, 0.8]) {
      const before = level();
      await note('slide', () => level() !== before, () => { find(selector).dispatchEvent(at('pointermove', box, x)); });
    }
    find(selector).dispatchEvent(at('pointerup', box, 0.8));
  };
  for (let round = 0; round < rounds; round++) {
    if (card !== 'map') {
      await note('open', () => root.querySelector('.back'), () => tap(find('.lamps')));
      await wait(150);
      await note('open', () => root.querySelector('.lamps'), () => tap(find('.back')));
      await wait(150);
      for (let n = 0; n < 2; n++) {
        const says = () => find('#lsl .lvb-i').getAttribute('aria-label'), before = says();
        await note('tap', () => says() !== before, () => tap(find('#lsl .lvb-i')));
        await wait(150);
      }
      await drag('#lsl');
    } else {
      await note('open', () => root.querySelector('#sheet.open .lvb'), () => tap(find('.rchip[data-room="1"]')));
      await wait(500); // it slides in
      await drag('#sheet .lvb[data-light=bar]');
      await wait(1000);
      for (const tab of ['lights', 'home']) {
        await note('tap', () => root.querySelector(`[data-tab=${tab}][aria-current]`), () => tap(find(`[data-tab=${tab}]`)));
        await wait(500);
      }
    }
    await wait(900); // what was let go is held for a moment
  }
  for (let n = 0; n < 4 * rounds; n++) {
    const from = performance.now();
    touchStates(el, n);
    times.update!.push(performance.now() - from);
    await wait(50);
  }
  for (let last = await frame(), n = 0; n < 18 * rounds; n++) {
    const now = await frame();
    times.frames!.push(now - last);
    last = now;
  }
  return times;
}

/** Home Assistant reports something: a temperature and a lamp, as it does all day. */
function touchStates(card: ReturnType<Window['testCard']>['card'], n: number) {
  const { hass } = card, states = { ...hass.states };
  for (const [id, state] of Object.entries(states)) {
    if (!state) continue;
    const { brightness } = state.attributes ?? {};
    if (id.startsWith('light.') && state.state === 'on' && brightness != null) states[id] = { ...state, attributes: { ...state.attributes, brightness: 60 + n * 37 % 190 } };
    else if (id.startsWith('sensor.') && id.includes('temperature') && Number(state.state)) states[id] = { ...state, state: (20 + n % 30 / 10).toFixed(1) };
  }
  card.hass = { ...hass, states };
}

/** What a finger does, for a minute from its first tap: how long it takes to arrive, until something is drawn, how far it slips, and whether its tap counts. */
async function touch(): Promise<Times> {
  const times: Times = { arrives: [], shows: [], slips: [], lost: [] };
  const { root } = window.testCard(), sign = document.createElement('div');
  sign.textContent = 'Your turn: tap buttons as you usually do, for a minute. It starts with your first tap';
  sign.style.cssText = 'position:fixed;inset:0 0 auto;z-index:99;padding:6px;background:#0009;color:#fff;font:16px system-ui;text-align:center;pointer-events:none';
  document.documentElement.append(sign);
  let down: PointerEvent | undefined;
  window.addEventListener('pointerdown', (ev) => {
    down = ev;
    times.arrives!.push(performance.now() - ev.timeStamp);
    timed(root, () => true, () => {}).then(() => times.shows!.push(performance.now() - ev.timeStamp), () => {});
  }, true);
  for (const type of ['pointerup', 'pointercancel'] as const) window.addEventListener(type, (ev) => {
    const from = down;
    if (!from) return;
    down = undefined;
    const clicked = new Promise<number>((resolve) => {
      window.addEventListener('click', () => resolve(0), { capture: true, once: true });
      setTimeout(() => resolve(1), 400);
    });
    times.slips!.push(Math.hypot(ev.clientX - from.clientX, ev.clientY - from.clientY));
    void clicked.then((lost) => times.lost!.push(lost));
  }, true);
  await new Promise((resolve) => window.addEventListener('pointerdown', resolve, { once: true }));
  sign.textContent = 'Tap buttons as you usually do, for a minute';
  await wait(60_000);
  return times;
}

/**
 * A day on the wall. Every minute it says that it is there, and how late its timer was at most: what is slow everywhere shows there first. Every ten
 * it says how much it holds and how even its frames are. It never ends by itself.
 */
async function soak(card: string) {
  const errors: string[] = [], { root, card: el } = window.testCard(), from = performance.now();
  window.addEventListener('error', (ev) => errors.push(ev.message));
  window.addEventListener('unhandledrejection', (ev) => errors.push(String(ev.reason)));
  let late = 0;
  for (let n = 0; ; n++) {
    if (n % 30 === 0) {
      void post('/beat', { minutes: Math.round((performance.now() - from) / 60_000), late: Math.round(late), hidden: document.hidden }).catch(() => {});
      late = 0;
    }
    touchStates(el, n);
    if (card !== 'map' && n % 30 === 0) {
      const button = root.querySelector('.back') ?? root.querySelector('.lamps');
      if (button) tap(button);
    }
    if (n % 300 === 0) {
      const gaps: number[] = [];
      for (let last = await frame(), i = 0; i < 120; i++) {
        const now = await frame();
        gaps.push(now - last);
        last = now;
      }
      const { memory } = performance as Performance & { memory?: { usedJSHeapSize: number } };
      await post('/soak', {
        minutes: Math.round((performance.now() - from) / 60_000), heap: memory?.usedJSHeapSize, nodes: root.querySelectorAll('*').length,
        pixels: [...root.querySelectorAll('canvas')].reduce((sum, { width, height }) => sum + width * height, 0),
        slowest: Math.max(...gaps), errors: errors.splice(0),
      }).catch(() => {}); // the computer may be away for a moment
    }
    const asleep = performance.now();
    await wait(2000);
    late = Math.max(late, performance.now() - asleep - 2000);
  }
}

async function runCase({ case: { kind, card }, mount, time, ready, rounds }: Setup) {
  startClock(time);
  await customElements.whenDefined(mount[0]);
  const defined = performance.now(), mounted = window.mount(...mount);
  while (!document.body.firstElementChild?.shadowRoot?.querySelector(ready)) {
    if (performance.now() > 60_000) throw new Error('the card never came');
    await frame();
  }
  const usable = await drawn();
  await mounted;
  if (kind === 'start') return { defined: [defined], usable: [usable] };
  await wait(1500);
  if (kind === 'use') return use(card, rounds);
  if (kind === 'touch') return touch();
  return soak(card);
}

// --- The runner ----------------------------------------------------------------------------------------------------

const visible = async () => { while (document.hidden) await wait(500); };

async function run() {
  const only = own.pathname === '/soak' ? 'soak' : '';
  const words = document.getElementById('words')!;
  // A page that is closed or hidden can still say so. One that crashes, or whose app is stopped, can't.
  const say = (page: string) => navigator.sendBeacon('/page', JSON.stringify({ page }));
  say('opened');
  window.addEventListener('pagehide', () => say('closed'));
  document.addEventListener('visibilitychange', () => say(document.hidden ? 'hidden' : 'shown'));
  for (const kind of ['freeze', 'resume']) document.addEventListener(kind, () => say(kind));
  const { hardwareConcurrency: cores } = navigator, { deviceMemory } = navigator as Navigator & { deviceMemory?: number };
  await post('/device', { agent: navigator.userAgent, width: innerWidth, height: innerHeight, sharp: devicePixelRatio, cores, deviceMemory });
  for (;;) {
    await visible();
    const { next, left } = await (await fetch(`/next?kind=${only}`)).json() as { next?: Case; left: number };
    if (!next) break;
    const shown = document.createElement('iframe');
    let hidden = false;
    const hide = () => { hidden ||= document.hidden; };
    document.addEventListener('visibilitychange', hide);
    const answer = await new Promise<{ times?: Times; error?: string }>((resolve) => {
      window.onmessage = ({ data }) => resolve(data as { times?: Times; error?: string });
      if (['start', 'use'].includes(next.kind)) setTimeout(() => resolve({ error: 'no answer' }), 240_000);
      shown.src = `/case?id=${encodeURIComponent(next.id)}`;
      document.body.append(shown);
    });
    document.removeEventListener('visibilitychange', hide);
    shown.remove();
    words.textContent = `${left - 1} left`;
    await post('/result', { id: next.id, ...(hidden ? { error: 'the screen was dark' } : answer) });
    await wait(300);
  }
  words.textContent = 'Done. Thank you!';
}

if (window.setup) {
  runCase(window.setup).then((times) => parent.postMessage({ times }, '*'), (error: unknown) => parent.postMessage({ error: String(error) }, '*'));
} else {
  const button = document.querySelector('button')!;
  const start = () => {
    button.remove();
    run().catch((error: unknown) => { document.getElementById('words')!.textContent = `Stopped: ${String(error)}. Load the page again to go on.`; });
  };
  button.onclick = start;
  if (own.search === '?now') start();
}
