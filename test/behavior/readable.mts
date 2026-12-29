// How well a card can be read: the contrast of its words with what is behind them, what is picked, and where a level is.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

/**
 * Words with less contrast than WCAG 2.2 asks for (AA), as the card is now. Not what is switched off or offline: that may be faint.
 * `blink`: how far everything that blinks is, from 0 to 1.
 */
const faintWords = (page: Page, blink: number) => page.evaluate((blink) => {
  type Colour = [red: number, green: number, blue: number, alpha: number];
  const dot = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  const read = (css: string): Colour => {
    dot.clearRect(0, 0, 1, 1);
    dot.fillStyle = css;
    dot.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = dot.getImageData(0, 0, 1, 1).data;
    return [r!, g!, b!, a! / 255];
  };
  const light = ([r, g, b]: Colour) => {
    const [x, y, z] = [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
  };
  const over = (top: Colour, below: Colour): Colour => {
    const mix = (n: 0 | 1 | 2) => top[n] * top[3] + below[n] * (1 - top[3]);
    return [mix(0), mix(1), mix(2), 1];
  };
  const around = (el: Element) => {
    const root = el.getRootNode();
    return el.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  };
  /** Of a gradient the lightest part, where light words are hardest to read. */
  const lightest = (image: string) => [...image.matchAll(/(?:rgba?|color|hsla?)\([^)]*\)/g)].map(([css]) => read(css))
    .sort((a, b) => light(b) * b[3] - light(a) * a[3])[0];
  const faint: string[] = [];
  // On the sky as it is now, where the page has one
  const skies = Array.from(document.querySelectorAll('*'), (card) => card.shadowRoot?.querySelector('.bg')).filter((el) => !!el);
  const page = (skies[0] && lightest(getComputedStyle(skies[0]).backgroundImage)) ?? [40, 60, 100, 1];
  const look = (root: Document | ShadowRoot) => root.querySelectorAll('*').forEach((el) => {
    if (el.shadowRoot && el.localName !== 'ha-icon') {
      // A line that is still fading in is there in a moment. What blinks is held still.
      for (const move of el.shadowRoot.getAnimations()) {
        const { iterations, duration } = move.effect?.getComputedTiming() ?? {};
        if (iterations === 1) move.finish();
        else if (iterations === Infinity) {
          move.pause();
          move.currentTime = Number(duration) * blink;
        }
      }
      look(el.shadowRoot);
    }
    const words = Array.from(el.childNodes, (node) => (node instanceof Text ? node.data.trim() : '')).join('');
    if (!words || !(el instanceof HTMLElement) || /^(?:style|option|script)$/.test(el.localName)) return;
    if (!el.offsetWidth || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    const behind: Colour[] = [];
    const style = getComputedStyle(el), ink = read(style.color);
    for (let at: Element | null = el; at; at = around(at)) {
      if (at.matches(':disabled,.dis,.na,[inert]')) return;
      const { opacity, backgroundImage, backgroundColor } = getComputedStyle(at);
      if (backgroundImage.includes('url(')) return; // a picture
      ink[3] *= Number(opacity);
      // A layer of its own, right behind its words
      const layer = getComputedStyle(at, '::before'), [r, g, b, alpha] = read(layer.backgroundColor);
      const between: Colour | undefined = layer.content !== 'none' && layer.zIndex === '-1' ? [r, g, b, alpha * Number(layer.opacity)] : undefined;
      const colours = [between, lightest(backgroundImage), read(backgroundColor)].filter((colour) => colour && colour[3] > 0) as Colour[];
      behind.push(...colours);
      if (colours.some(([, , , alpha]) => alpha === 1)) break;
    }
    const ground = behind.reduceRight<Colour>((below, colour) => over(colour, below), page);
    const [more, less] = [light(over(ink, ground)), light(ground)].sort((a, b) => b - a) as [number, number];
    const ratio = (more + 0.05) / (less + 0.05);
    if (ratio < (parseFloat(style.fontSize) >= 24 ? 3 : 4.5)) faint.push(`${ratio.toFixed(1)}: ${words.slice(0, 30)} (${el.localName}.${el.className})`);
  });
  look(document);
  return [...new Set(faint)];
}, blink);

export const readable = (...scenarios: string[]): Behavior[] => scenarios.map((scenario) => ({
  name: `every word in ${scenario} stands out from what is behind it`, scenario,
  async check(page) {
    // Words may fade as something blinks, or what is behind them may get lighter.
    for (const blink of [0, 0.5]) assert.deepEqual(await faintWords(page, blink), []);
  },
}));

export const pickedOnMap: Behavior[] = [
  {
    name: 'a room picked for the robot has another colour on the plan', scenario: 'now',
    async check(page) {
      await page.locator('.head [data-tab=chores]').click({ timeout: 3000 });
      const floors = () => page.locator('.floor').evaluateAll((all) => all.map((floor) => {
        for (const fade of floor.getAnimations()) fade.finish();
        return floor.checkVisibility() && getComputedStyle(floor).fill;
      }));
      const before = await floors();
      await page.locator('.rchip', { hasText: 'Kitchen' }).click({ timeout: 3000 });
      await page.locator('.rchip.chosen').waitFor({ timeout: 3000 });
      const after = await floors();
      assert.ok(after.every(Boolean), 'every floor shows');
      assert.equal(after.filter((fill, i) => fill !== before[i]).length, 1);
    },
  },
  {
    name: 'on every tab, what is picked has an edge that nothing beside it has', scenario: 'now',
    async check(page) {
      const edges = (all: string) => page.locator(all).evaluateAll((buttons) => buttons.map((el) => {
        for (const flash of el.getAnimations()) flash.finish(); // of the tap
        return getComputedStyle(el).boxShadow !== 'none';
      }));
      for (const [n, tab] of ['home', 'lights', 'climate', 'chores'].entries()) {
        await page.locator(`.head [data-tab=${tab}]`).click({ timeout: 3000 });
        await page.locator(`.head [data-tab=${tab}][aria-current]`).waitFor({ timeout: 3000 });
        assert.deepEqual(await edges('.head .panels button'), [0, 1, 2, 3].map((at) => at === n), tab);
      }
    },
  },
  {
    name: 'a picked room’s label still has the colour of its reading, the one that the room and its chart have', scenario: 'climate',
    async check(page) {
      const { label, room, picked, others } = await page.evaluate(() => {
        const { root } = window.testCard();
        const [chip, ...more] = root.querySelectorAll('.rchip.sel');
        for (const fade of root.getAnimations()) if (fade instanceof CSSTransition) fade.finish();
        const colour = (css: string) => Object.assign(document.createElement('i').style, { color: css }).color;
        return {
          label: getComputedStyle(chip!.querySelector('.v')!).color, room: colour(getComputedStyle(root.querySelector('.floor.sel')!).getPropertyValue('--reading')),
          picked: getComputedStyle(chip!).borderColor, others: [more.length, getComputedStyle(root.querySelector('.rchip:not(.sel)')!).borderColor],
        };
      });
      assert.ok(room);
      assert.equal(label.replaceAll(' ', ''), room.replaceAll(' ', ''));
      assert.equal(others[0], 0);
      assert.notEqual(picked, others[1]);
    },
  },
];

export const levelsShow = (scenario: string): Behavior[] => [{
  name: `in ${scenario} a bar shows where its level is from 1% to 100%, clear of its round corners`, scenario,
  async check(page) {
    const wrong = await page.evaluate(() => {
      const found: string[] = [];
      const { root } = window.testCard();
      // The rows of an opening panel come in one by one, each a little smaller at first.
      for (const moving of root.getAnimations()) if (moving.effect?.getComputedTiming().endTime !== Infinity) moving.finish();
      for (const bar of root.querySelectorAll<HTMLElement>('.lvb.on:not(.plain,.grad)')) {
        const fill = bar.querySelector<HTMLElement>(':scope > b')!, before = bar.style.getPropertyValue('--lp');
        fill.style.transition = 'none';
        for (const level of [0, 1, 5, 50, 99, 100]) {
          bar.style.setProperty('--lp', `${level}%`);
          const { width, height } = fill.getBoundingClientRect(), mark = /^2px ([\d.]+)%/.exec(getComputedStyle(fill).backgroundSize);
          const say = (what: string) => found.push(`${bar.className} at ${level}%: ${what}`);
          if (Math.abs(width - bar.clientWidth * level / 100) > 0.6) say(`the fill is ${width} of ${bar.clientWidth}`);
          if (getComputedStyle(fill).opacity !== '1') say('its fill doesn’t show');
          if (!mark) { say('missing end mark'); continue; }
          if (level === 0 || level === 100) continue;
          // How high up the round corner hides the end of the fill
          const round = Math.min(height / 2, parseFloat(getComputedStyle(bar).borderRadius));
          const inside = Math.max(0, round - Math.min(width, bar.clientWidth - width + 2));
          const hidden = round - Math.sqrt(round ** 2 - inside ** 2);
          if (height * Number(mark[1]) / 100 < hidden + 6) say(`its end is hidden up to ${hidden.toFixed(1)}`);
        }
        bar.style.setProperty('--lp', before);
        fill.style.transition = '';
      }
      return [root.querySelectorAll('.lvb.on').length > 4, found];
    });
    assert.deepEqual(wrong, [true, []]);
  },
}];
