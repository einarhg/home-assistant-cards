// Templates as HTML, for the views that are strings and for whatever has no browser. What they draw is in the cards' own tests.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attributes, html, live, nothing, raw, svg } from '../../src/ui/html.ts';

const NAME = `Kid's "den" & <attic>`, SAFE = 'Kid&#39;s &quot;den&quot; &amp; &lt;attic&gt;';

test('a name in a template is text, wherever it is', () => {
  assert.equal(String(html`<b title=${NAME} class="a ${NAME} b" id="${NAME}">${NAME}</b>`), `<b title="${SAFE}" class="a ${SAFE} b" id="${SAFE}">${SAFE}</b>`);
  assert.equal(String(html`<p>the width=${NAME}, 1 < ${2}</p>`), `<p>the width=${SAFE}, 1 < 2</p>`, 'also after what looks like an attribute');
});

test('a template fits into a string and into another template, and so does a list of them', () => {
  const icon = html`<i class="x"></i>`;
  assert.equal(`<p>${icon}</p>`, '<p><i class="x"></i></p>');
  assert.equal([icon, '<hr>'].join(''), '<i class="x"></i><hr>');
  assert.equal(String(html`<ul>${['a', '<b>'].map((name) => html`<li>${name}</li>`)}</ul>`), '<ul><li>a</li><li>&lt;b&gt;</li></ul>');
  assert.equal(String(html`<svg>${svg`<circle r=${3}></circle>`}${raw('<path d="M0 0"/>')}</svg>`), '<svg><circle r="3"></circle><path d="M0 0"/></svg>');
});

test('an attribute is there, empty or not there, and nothing shows as nothing', () => {
  assert.equal(String(html`<b title=${nothing} a=${''} b="${nothing}" c=${false} ?d=${true} ?e=${false} ?f=${nothing}></b>`), '<b a="" c="false" d=""></b>');
  assert.equal(String(html`<b>${nothing}${null}${undefined}${''}${0}</b>`), '<b>0</b>');
});

test('attributes that a view is given are safe, and those without a value are left out', () => {
  assert.equal(String(html`<button ${attributes({ 'data-a': NAME, inert: undefined, 'aria-pressed': false, 'data-n': 0 })}>x</button>`),
    `<button data-a="${SAFE}" aria-pressed="false" data-n="0">x</button>`);
});

test('what is compared with the page is in the HTML as what it is at first', () => {
  assert.equal(String(html`<input .value=${live(NAME)} ?disabled=${live(false)}>`), `<input value="${SAFE}">`);
  assert.equal(String(html`<option .selected=${live(true)}></option><option .selected=${live(false)}></option>`), '<option selected=""></option><option></option>');
  assert.equal(String(html`<b class=${live('a')} .textContent=${live(NAME)}></b><i></i>`), `<b class="a">${SAFE}</b><i></i>`);
  assert.throws(() => String(html`<b @click=${() => {}}></b>`), /@click is only for a page/);
});
