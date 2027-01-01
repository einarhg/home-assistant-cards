import assert from 'node:assert/strict';
import test from 'node:test';
import { readSettings } from '../../config/load.mts';
import { readHome } from '../../src/home/home.ts';
import { MapSelection } from '../../src/cards/floorplan-panel/selection.ts';

const { home } = readHome(readSettings('townhouse'));
assert.ok(home);
const [lower, upper] = home.floors;
assert.ok(lower && upper);
const downstairs = lower.rooms[0]!, upstairs = upper.rooms[0]!;

test('changing floors closes the sheet but retains the side panel choice until the next pick', () => {
  const selection = new MapSelection();
  selection.reset(home.floors, 'missing');
  assert.equal(selection.floor, lower);
  selection.showRoom(downstairs.id);
  assert.equal(selection.room, downstairs);
  assert.equal(selection.picked, downstairs.id);
  const destination = selection.floorWith(upstairs.id);
  assert.equal(destination, upper);
  selection.selectFloor(destination.id);
  assert.equal(selection.room, undefined);
  assert.equal(selection.picked, downstairs.id);
  selection.pick(upstairs.id);
  assert.equal(selection.picked, upstairs.id);
  assert.equal(selection.room, undefined);
  assert.ok(selection.isHere(upstairs.id));
  assert.ok(!selection.isHere(downstairs.id));
  assert.ok(selection.isHere('not_drawn'));
});

test('switching tabs keeps the last room, dismissing its sheet clears it, and a reset forgets both', () => {
  const selection = new MapSelection();
  selection.reset(home.floors, upper.id);
  selection.showRoom(upstairs.id);
  assert.equal(selection.room, upstairs);
  selection.closeSheet();
  assert.equal(selection.picked, upstairs.id);
  assert.equal(selection.room, undefined);
  selection.showRoom(undefined);
  assert.equal(selection.picked, undefined);
  selection.showRoom(upstairs.id);
  selection.reset([]);
  assert.equal(selection.floor, undefined);
  assert.equal(selection.picked, undefined);
  assert.equal(selection.room, undefined);
  assert.equal(selection.floorWith(upstairs.id), undefined);
  selection.showRoom(undefined);
  assert.equal(selection.room, undefined);
});
