// One card, one button, one selector (docs/architecture.md, "How it looks"): whatever somebody can tap is one of the shared parts, it has no
// corners, and a part looks the same on every screen. A colour or a corner of its own shows up here.
import assert from 'node:assert/strict';
import { LIFT } from '../../src/ui/styles.ts';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

/** What may look like itself: a picture, a colour to pick, a whole tile that is one target, and what stands on the plan. */
const OWN_LOOK = '.pl-art,.rest-cover,.poster,.tile:not(.btn),.cover *,.more,.swb,.rd,.room,.lvb,.lamps .lamp,svg *,.plan *,.over *,.danger *,[role=slider]';

const looks = (page: Page) => page.evaluate(({ own, lift }) => {
  const sample = document.createElement('i');
  sample.style.boxShadow = lift;
  document.body.append(sample);
  const raised = getComputedStyle(sample).boxShadow;
  sample.remove();
  const strays: string[] = [], made = new Set<string>(), words = new Set<string>(), picked = new Set<string>(), corners = new Set<string>(), sizes = new Set<number>();
  const round = (px: string, scale: number) => String(Math.round(parseFloat(px) / scale));
  const look = (root: Document | ShadowRoot) => root.querySelectorAll('*').forEach((el) => {
    if (el.shadowRoot && el.localName !== 'ha-icon') {
      for (const move of el.shadowRoot.getAnimations()) if (move.effect?.getComputedTiming().iterations === 1) move.finish();
      look(el.shadowRoot);
    }
    if (!(el instanceof HTMLElement) || !el.offsetWidth || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return;
    const { backgroundColor: ground, backgroundImage: light, borderTopColor: edge, borderBottomColor: base,
      borderLeftWidth: line, borderTopLeftRadius: corner, boxShadow: shadow, color, fontSize } = getComputedStyle(el);
    const probe = document.createElement('i');
    probe.style.cssText = 'position:absolute;width:calc(var(--s,1px)*100)';
    const scale = () => { (el instanceof HTMLSelectElement ? el.parentElement! : el).append(probe); const s = probe.getBoundingClientRect().width / 100; probe.remove(); return s || 1; };
    const name = `${el.localName}.${el.className} "${el.textContent?.trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
    if (el.matches('.card,.pl-in,.sheet,.adjust,.status,article,.tiles>:not(.others),.others>*') && parseFloat(line) && corner !== '0px') corners.add(round(corner, scale()));
    // A button and a list to open are made of the same, wherever they are.
    const surface = () => made.add([light.replace(/url\(.*?"\),? ?/, ''), edge, base].join(' | '));
    if (!el.matches('button,summary,select,a,[role=button]') || el.matches(own)) return;
    if (el.matches('.btn,.pick>button') && getComputedStyle(el).appearance !== 'none') strays.push(`${name} looks as the browser draws it`);
    // The shape says what can be tapped: nothing has corners. Only a button that is larger than most is squared off a little, like a card.
    if (el.matches('.btn,.pick>button,select') && !corner.endsWith('%')) {
      const larger = el.matches('.btn:is(.tile,.wide,.large):not(.round)'), like = round(corner, scale());
      if (larger ? like !== '19' : parseFloat(corner) < Math.min(el.offsetHeight, el.offsetWidth, 56 * scale()) / 2 - 1) {
        strays.push(`${name} has corners of ${like}`);
      }
    }
    if (el.matches('.btn')) {
      const active = el.matches('.on,.run,.warn,.bad,.arm,.live,.sky,.good,.heat,[aria-pressed=true],details[open]>summary');
      const flat = active || el.matches('.quiet,.go');
      if (shadow !== (flat ? 'none' : raised)) strays.push(`${name} has the wrong shadow: ${shadow}`);
      if (!flat || el.matches('.quiet.round:not(.lvb-t)') && !active) {
        surface();
        if (base === edge) strays.push(`${name} has no top highlight`);
        words.add(color);
        if (!el.matches('.round')) sizes.add(Number(round(fontSize, scale())));
      }
      if (el.matches('.on,[aria-pressed=true]') && !el.style.cssText.includes('--c')) picked.add([ground, color].join(' | '));
    } else if (el.matches('.pick>button')) {
      if (el.matches('[aria-pressed=true],[aria-current]') && !el.style.cssText.includes('--c')) picked.add([ground, color].join(' | '));
    } else if (el.matches('select')) surface();
    else if ((light !== 'none' || !/, 0\)$/.test(ground) || shadow !== 'none' || parseFloat(line))) strays.push(name);
  });
  look(document);
  return { strays: [...new Set(strays)], made: [...made], words: [...words], picked: [...picked], corners: [...corners], sizes: [...sizes].filter((size) => size > 15) };
}, { own: OWN_LOOK, lift: LIFT });

export const sameParts = (...scenarios: string[]): Behavior[] => scenarios.map((scenario) => ({
  name: `in ${scenario} everything to tap is one of the shared parts, and each looks the same`, scenario,
  async check(page) {
    const { strays, made, words, picked, corners, sizes } = await looks(page);
    assert.deepEqual(strays, []);
    assert.ok(made.length < 2, `buttons and lists to open are made of the same, not of\n${made.join('\n')}`);
    assert.ok(words.length < 2, `and buttons have the same words, not\n${words.join('\n')}`);
    assert.ok(picked.length < 2, `one look of what is picked, not\n${picked.join('\n')}`);
    assert.deepEqual(corners.filter((corner) => corner !== '20'), [], 'the corners of the cards');
    assert.deepEqual(sizes, [], 'no button has larger words than the others');
  },
}));
