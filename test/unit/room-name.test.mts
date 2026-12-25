import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nameHtml, splitAt } from '../../src/ui/room-name.ts';

const split = (name: string, names: readonly string[]) => {
  const at = splitAt(name, names);
  return at ? `${name.slice(0, at)}-${name.slice(at)}` : name;
};

test('a long name in one word is split before the ending that most names share', () => {
  const german = ['Schlafzimmer', 'Badezimmer', 'Gästezimmer', 'Speisezimmer', 'Küche', 'Abstellraum', 'WC'];
  assert.deepEqual(german.map((name) => split(name, german)), ['Schlaf-zimmer', 'Bade-zimmer', 'Gäste-zimmer', 'Speise-zimmer', 'Küche', 'Abstellraum', 'WC']);
  const dutch = ['Slaapkamer', 'Badkamer', 'Woonkamer', 'Kinderkamer boven'];
  assert.deepEqual(dutch.map((name) => split(name, dutch)), ['Slaap-kamer', 'Badkamer', 'Woon-kamer', 'Kinderkamer boven'], 'one of eight letters has room');
});

test('two names alone say nothing about their words, and what is the same twice counts once', () => {
  assert.equal(splitAt('Kinderzimmer', ['Kinderzimmer', 'Schlafzimmer', 'Küche']), 0);
  assert.equal(splitAt('Kinderzimmer', ['Kinderzimmer', 'Kinderzimmer', 'Schlafzimmer']), 0);
});

test('a name with a soft hyphen of its own is left as it is, and no name gets into the HTML raw', () => {
  const rooms = ['Kinder\u00adzimmer', 'Schlafzimmer', 'Badezimmer', 'Gastzimmer'].map((name) => ({ name }));
  assert.equal(nameHtml('Kinder\u00adzimmer', rooms), 'Kinder\u00adzimmer');
  assert.equal(String(nameHtml('Schlafzimmer', rooms)), '<span>Schlaf<i class="split"></i>zimmer</span>');
  assert.equal(String(nameHtml('<b>&zimmer', rooms)), '<span>&lt;b&gt;&amp;<i class="split"></i>zimmer</span>');
  assert.equal(nameHtml('Küche', rooms), 'Küche');
});
