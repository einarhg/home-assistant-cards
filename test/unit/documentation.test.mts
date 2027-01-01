import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { test } from 'node:test';
import { pictures } from '../../tools/picture-layout.mts';
import { lightRows } from '../../src/devices/light/room-lights.ts';
import { actionsOn, readHome } from '../../src/home/home.ts';

test('the setup guide matches the minimum host and a supported settings version', () => {
  const metadata = JSON.parse(readFileSync('hacs.json', 'utf8')) as { homeassistant: string };
  const setup = readFileSync('docs/setup.md', 'utf8');
  assert.equal(setup.match(/requires Home Assistant ([\d.]+) or later/)?.[1], metadata.homeassistant);
  const version = Number(setup.match(/settings format stays at `"version": (\d+)`/)?.[1]);
  assert.deepEqual(readHome({ version, rooms: {} }).problems, []);
});

test('relative Markdown links reach an existing file, directory or heading', () => {
  const files = new Set(execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean));
  const guides = [...files].filter(path => path.endsWith('.md'));
  const documents = new Map(guides.map(path => [path, readFileSync(path, 'utf8').replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, '')]));
  const anchors = new Map<string, Set<string>>();
  for (const [path, text] of documents) {
    const ids = new Set<string>();
    for (const match of text.matchAll(/^#{1,6}\s+(.+)$/gm)) {
      const slug = match[1]!.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
      let id = slug;
      for (let n = 1; ids.has(id); n++) id = slug + '-' + n;
      ids.add(id);
    }
    anchors.set(path, ids);
  }
  const broken: string[] = [];
  for (const [path, text] of documents) {
    for (const [, link] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (!link || /^[a-z]+:/i.test(link)) continue;
      const [file, anchor] = decodeURIComponent(link).split('#');
      const target = file ? posix.join(posix.dirname(path), file) : path;
      const directory = target.endsWith('/') ? target : target + '/';
      const exists = files.has(target) || [...files].some(name => name.startsWith(directory));
      if (!exists || anchor && target.endsWith('.md') && !anchors.get(target)?.has(anchor)) {
        broken.push(path + ' → ' + link);
      }
    }
  }
  assert.deepEqual(broken, []);
});

test('the picture generator covers the README gallery and each image has a description', () => {
  const readme = readFileSync('README.md', 'utf8');
  const images = [...readme.matchAll(/!\[([^\]]*)\]\(docs\/pictures\/([\w-]+)\.webp\)/g)];
  assert.deepEqual(images.map(match => match[2]).sort(), Object.keys(pictures).sort());
  for (const [, description, name] of images) {
    assert.ok(description?.trim(), name);
    const bytes = readFileSync(`docs/pictures/${name}.webp`);
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', name);
  }
});

test('the settings guide gives the desk lamp its own control and keeps Read on the study panel', () => {
  const example = readFileSync('config/README.md', 'utf8').match(/```json\r?\n([\s\S]*?)```/);
  assert.ok(example);
  const { home, problems } = readHome(JSON.parse(example[1]!));
  assert.deepEqual(problems, []);
  assert.ok(home);
  const states = { 'light.desk': { state: 'on' }, 'light.study_ceiling': { state: 'on' } };
  const [study] = lightRows({ states }, home);
  assert.ok(study);
  assert.deepEqual(study.lamps.flatMap(lamp => lamp.lights), ['light.study_ceiling']);
  assert.deepEqual(study.apart.flatMap(lamp => lamp.lights), ['light.desk']);
  assert.deepEqual(actionsOn(home, 'map'), []);
  assert.deepEqual(actionsOn(home, 'room-panel', home.main).map(action => action.run), ['scene.reading']);
});
