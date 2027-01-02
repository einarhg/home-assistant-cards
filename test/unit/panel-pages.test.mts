import assert from 'node:assert/strict';
import test from 'node:test';
import { PanelPages } from '../../src/cards/room-panel/pages.ts';
import { readHome } from '../../src/home/home.ts';

test('the panel returns to its configured page after photos and leaves dashboard views to the host', () => {
  const pages = new PanelPages();
  const home = readHome({ version: 2, rooms: {} }).home!;
  assert.equal(pages.open('lights', 'home'), true);
  assert.equal(pages.current('lights', home, undefined, false), 'home');
  pages.reset();
  assert.equal(pages.current('lights', home, undefined, false), 'lights');
  assert.equal(pages.open('lights', 'music'), false);
  assert.equal(pages.open('music', 'home'), false);
  assert.equal(pages.open('lights', 'other'), false);
  assert.equal(pages.current('lights', home, undefined, false), 'lights');
});

test('missing equipment and extra screen space change which panel pages are available', () => {
  const pages = new PanelPages();
  const home = readHome({ version: 2, rooms: { den: { name: 'Den' } } }).home!;
  for (const page of ['covers', 'alarm', 'movie', 'music', 'rest'] as const) {
    assert.equal(pages.current(page, home, home.main, false), 'home');
  }
  pages.open('home', 'rest');
  assert.equal(pages.current('home', home, home.main, true), 'rest');
  assert.equal(pages.current('home', home, home.main, false), 'home');
});
