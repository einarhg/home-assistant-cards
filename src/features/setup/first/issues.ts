// What somebody should look at in a first version of the settings: what was guessed, and what Home Assistant doesn't say. Each is a thing of its
// own, with everything that it is about, so that a page can ask it in its own way (first-draft.ts) and a tool can print it as one question.

import { say } from '../../../core/say.ts';

type Machine = 'washer' | 'dryer' | 'dishwasher';
/** A device in the settings by its ID. */
interface OfDevice { device: string; name: string }
/** A room in the settings by its ID. */
interface OfRoom { room: string; name: string }
/** `devices`: IDs in the settings. `found`: IDs in Home Assistant. Each list has all there are, and `names` is in the same order. */
export type Issue =
  | OfRoom & { kind: 'no-light' }
  | OfRoom & { kind: 'light-choice'; entities: string[] }
  | OfRoom & { kind: 'temperature-choice' | 'climate-choice'; taken: string; entities: string[] }
  | { kind: 'no-areas' }
  | { kind: 'unplaced'; entities: string[] }
  | { kind: 'appliance-type' | 'readings' | 'moments'; found: string[]; names: string[] }
  | OfDevice & { kind: 'appliance-waiting'; type: Machine }
  | OfDevice & { kind: 'appliance-buttons'; entities: string[] }
  | OfDevice & { kind: 'robot-rooms' }
  | { kind: 'doors-inside' | 'main-speaker' | 'leaks' | 'others' | 'people'; devices: string[]; names: string[] }
  | { kind: 'scripts'; entities: string[] }
  | { kind: 'outdoor' }
  | { kind: 'picture' };

/** The first of many, and how many others there are: a line of text has no room for a hundred. */
function some(names: readonly string[]) {
  const [first, more] = [names.slice(0, 20).join(', '), names.length - 20];
  return more > 0 ? say('{names} and {n} more', { names: first, n: more }) : first;
}

/** The issue as one line of text, for a list that nobody can press. It has entity IDs and the names of settings, for whoever edits those. */
export function questionOf(issue: Issue): string {
  switch (issue.kind) {
    case 'no-light': return say('{name} has no light. Is that right, and should it be shown at all?', issue);
    case 'light-choice': return say('{name}: which light stands for the room? It has {n} and no group. A light group in Home Assistant works best.',
      { name: issue.name, n: issue.entities.length });
    case 'temperature-choice': return say('{name}: which temperature sensor counts? Taken: {taken}', issue);
    case 'climate-choice': return say('{name}: which thermostat counts? Taken: {taken}, not {others}',
      { name: issue.name, taken: issue.taken, others: issue.entities.filter((id) => id !== issue.taken).join(', ') });
    case 'no-areas':
      return say('Home Assistant has no areas, so there are no rooms yet. Make them there first, and put the devices in them. Or name the rooms here.');
    case 'unplaced': return say('Which rooms are these in: {names}? They have no area, so no room has them.', { names: some(issue.entities) });
    case 'appliance-type':
      return say('Is one of these a washer, dryer or dishwasher: {names}? They say what they are doing, but not what they are.',
        { names: issue.names.join(', ') });
    case 'appliance-waiting': return {
      washer: say('{name}: is it a washer? Should the cards remember that the finished load is still inside?', issue),
      dryer: say('{name}: is it a dryer? Should the cards remember that the finished load is still inside?', issue),
      dishwasher: say('{name}: is it a dishwasher? Should the cards remember that the finished load is still inside?', issue),
    }[issue.type];
    case 'appliance-buttons':
      return say('{name}: do any of these start, pause, stop or switch it: {names}? None was taken, because their names don’t say it clearly.',
        { name: issue.name, names: issue.entities.join(', ') });
    case 'robot-rooms': return `${say('{name}: which rooms may it clean?', issue)} ${
      say('Its page needs their numbers from the robot’s app, or areas matched in its settings in Home Assistant.')}`;
    case 'doors-inside': return say('Which of these doors are inside the home: {names}? They get {setting}, so that an open one is no warning.',
      { names: issue.names.join(', '), setting: '"inside": true' });
    case 'main-speaker': return say('Which is the main speaker: {names}? It gets {setting}. Now it is the first.',
      { names: issue.names.join(', '), setting: '"main": true' });
    case 'leaks': return say('Do these all notice a leak: {names}? One that notices rain doesn’t belong in the devices.', { names: issue.names.join(', ') });
    case 'others': return [
      say('Which of these should be on the screens: {names}?', { names: issue.names.join(', ') }),
      say('They show what they are doing, and a tap opens Home Assistant’s own details. Their {setting} can add facts and buttons.', { setting: '"entities"' }),
    ].join(' ');
    case 'readings':
      return say('These only have readings, so none was taken: {names}. Should some be on a screen? The Home Map has the tabs Security and Energy for that.',
        { names: some(issue.names) });
    case 'moments': return say('These tell only when something happens, like a doorbell: {names}. Should one be on a screen, with when it was?',
      { names: some(issue.names) });
    case 'people': return say('Whose presence should show? Taken: everybody in Home Assistant, {n} people.', { n: issue.devices.length });
    case 'scripts': return say('Which of these should be buttons: {names}?', { names: issue.entities.slice(0, 12).join(', ') });
    case 'outdoor': return say('Is one of the rooms a balcony, terrace or garden? It gets {setting}, and home.outside if its sensors are the outside reading.',
      { setting: '"outdoor": true' });
    case 'picture': return say('Is there a picture of the home for the floor plan, with one length you know?');
  }
}
