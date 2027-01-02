// A form for any part of the settings, made from its rules and its labels: a field for each setting, and what happens when one is used.
// It keeps nothing of the settings. Whoever has it gets each change as the whole of the settings with that one thing different.

import { PLAN_DEFAULTS } from '../../../home/settings.ts';
import { say } from '../../../core/say.ts';
import { decimalNumber } from '../../../core/num.ts';
import { isRecord } from '../../../home/rules.ts';
import type { Problem, Rule } from '../../../home/rules.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import type { FormField } from '../form.ts';
import type { SetupHass } from '../inventory.ts';
import { addFree, entitiesHtml, robotRoomsHtml, rolesFound } from './device-parts.ts';
import { defaultsOf, optionsOf, sameChoice } from './choices.ts';
import type { Label } from './label.ts';
import { listHtml, pickOne } from './lists.ts';
import { fieldsAt, knownAt, stepsOf, valueAt, withoutItem, withValue } from './paths.ts';
import { entityGroups, entityPickerHtml, iconPickerHtml } from './picker.ts';
import { sorted } from '../sorting.ts';
import { colourHtml, fieldHtml, longInput, numbersText, selectHtml, textInput, tickHtml } from './widgets.ts';
import type { About } from './widgets.ts';
import { metresText } from './words.ts';

export interface FieldsHost {
  readonly hass: SetupHass;
  settings(): Settings;
  change(settings: Settings): void;
}
interface Which {
  /** Only these fields, or all but those. */
  only?: readonly string[];
  without?: readonly string[];
  /** What else there is to say below a field. */
  notes?: Readonly<Record<string, Html | '' | undefined>>;
  /** What a field is without a choice, where that depends on the home. */
  empty?: Readonly<Record<string, string>>;
}
/** Nothing in it is needed, so it is there as soon as something is. */
const isFree = ({ sort }: Rule<unknown>) => sort.is === 'fields' && Object.values(sort.fields).every((field) => field.optional);

/** The item of a list that this one is inside of, which stays open when this one closes. */
const around = (item: string) => (item.split('/').length > 3 ? item.split('/').slice(0, -2).join('/') : '');

/** One place in the settings, for whoever draws it. */
export interface Place { at: string; rule: Rule<unknown>; label: Label; value: unknown }

export class Fields {
  readonly host: FieldsHost;
  /** The field whose choices are open, and what is searched in them. */
  open = '';
  query = '';
  /** The item of a list that is open. */
  item = '';
  /** What is typed as the name of a new entry. */
  fresh = '';
  /** What somebody types, as they typed it: "1," is no number yet, and "Living " has a space that goes nowhere. */
  private typed: { at: string; text: string } | undefined;
  /** Where the keyboard goes once this is drawn. */
  private focus = '';

  constructor(host: FieldsHost) {
    this.host = host;
  }

  get hass() { return this.host.hass; }
  get settings() { return this.host.settings(); }
  /** Puts something in a place, or takes out what is there. A part that has nothing left in it goes too, unless something in it is needed. */
  set(at: string, value: unknown) {
    let settings = withValue(this.settings, at, value);
    for (let steps = stepsOf(at).slice(0, -1); value === undefined && steps.length; steps = steps.slice(0, -1)) {
      const path = steps.join('/'), { rule, value: left } = knownAt(settings, path) ?? {};
      const free = rule?.sort.is === 'names' || !!rule && isFree(rule);
      if (!rule?.optional || !free || !isRecord(left) || Object.keys(left).length) break;
      settings = withValue(settings, path, undefined);
    }
    this.host.change(settings);
  }

  /** Closes what is open: something else is shown now. */
  clear() {
    this.open = this.query = this.item = this.fresh = '';
    this.typed = undefined;
  }
  /** A selector for what gets the keyboard now, once. */
  takeFocus() {
    const { focus } = this;
    this.focus = '';
    return focus;
  }

  textOf(at: string, value: unknown) { return this.typed?.at === at ? this.typed.text : typeof value === 'string' ? value : ''; }
  private numberText(at: string, value: unknown, metres: boolean) {
    return this.typed?.at === at || typeof value !== 'number' ? this.textOf(at, value) : metres ? metresText(value, this.settings) : numbersText([value]);
  }

  aboutOf({ at, rule, label, value }: Place): About {
    const wrong: Problem[] = [];
    const empty = label.defaultNumber === undefined ? (label.empty ? say(label.empty) : '') : numbersText([label.defaultNumber]);
    if (value !== undefined && !['fields', 'list', 'names'].includes(rule.sort.is)) rule.check(value, '', wrong);
    return {
      at, name: say(label.name), hint: label.hint ? say(label.hint) : '', empty, wrong: wrong[0]?.message ?? '',
      lacks: !rule.optional && (value === undefined || value === '' || Array.isArray(value) && !value.length),
    };
  }

  /** Every field of a part of the settings that somebody can fill in. What few homes need is under More. */
  html(path: string, { only, without = [], notes = {}, empty = {} }: Which = {}): Html {
    const beside = valueAt(this.settings, path);
    const shown = fieldsAt(this.settings, path).filter(({ key, label }) => !label.elsewhere && (only?.includes(key) ?? !without.includes(key))
      && (!label.when || isRecord(beside) && label.when(beside)));
    const one = ({ key, ...field }: typeof shown[number]) => {
      const value = valueAt(this.settings, field.at);
      return html`${this.field({ ...field, value }, empty[key])}${notes[key] ?? ''}`;
    };
    const rare = shown.filter(({ label }) => label.rare), usual = shown.filter((field) => !rare.includes(field));
    const isSet = rare.some(({ at }) => valueAt(this.settings, at) !== undefined);
    return html`${usual.map(one)}${rare.length ? html`<details ?open=${isSet || !usual.length}><summary>${say('More')}</summary>${rare.map(one)}</details>`
      : ''}`;
  }

  /** The field for one place, by what its value is. */
  field(place: Place, empty?: string): Html {
    const { at, rule: { sort, optional }, label, value } = place, about = this.aboutOf(place), text = typeof value === 'string' ? value : undefined;
    switch (sort.is) {
      case 'flag': return html`<div class="field">${tickHtml(about, value === true)}</div>`;
      case 'number': {
        const unit = label.metres ? 'm' : label.unit ?? '';
        return fieldHtml(about, textInput(about, this.numberText(at, value, !!label.metres), { number: true, unit }));
      }
      case 'entity': return fieldHtml(about, this.entity(place, { needed: !optional, empty }), { label: false });
      case 'icon': {
        const open = this.open === at, shown = textInput({ ...about, empty: 'mdi:…' }, this.textOf(at, value));
        return fieldHtml(about, iconPickerHtml({ at, name: about.name, value: text, shown, empty: about.empty || say('None'), open, wrong: !!about.wrong }),
          { label: false });
      }
      case 'colour': return fieldHtml(about, colourHtml(about, text), { label: false });
      case 'area': case 'choice': case 'id': {
        if (sort.is === 'id' && !sort.of) return fieldHtml(about, textInput(about, this.textOf(at, value)));
        return fieldHtml(about, selectHtml({ ...about, empty: about.empty || say(optional ? 'None' : 'Choose one') }, String(value ?? ''),
          optionsOf(this, place), !!optional));
      }
      case 'long': return fieldHtml(about, longInput(about, this.textOf(at, value)));
      case 'numbers': case 'place': return fieldHtml(about, textInput(about, this.typed?.at === at ? this.typed.text : numbersText(value)));
      case 'fields': return this.group(place, about);
      case 'list': return listHtml(this, place, about);
      case 'names': return sort.item.sort.is === 'entity' ? entitiesHtml(this, place, about) : robotRoomsHtml(this, place, about);
      case 'page': return fieldHtml(about, textInput({ ...about, empty: '/home-map/home' }, this.textOf(at, value)));
      default: return fieldHtml(about, textInput(about, this.textOf(at, value)));
    }
  }

  /** The button of an entity, with what else fits once it is open. */
  entity({ at, rule: { sort }, label, value }: Place, { needed = false, name = say(label.name),
    empty }: { needed?: boolean; name?: string; empty?: string | undefined } = {}) {
    const domains = sort.is === 'entity' ? sort.domains : [], { hass } = this, open = this.open === at;
    return entityPickerHtml(hass, {
      at, name, value: typeof value === 'string' ? value : undefined, empty: empty ?? (label.empty ? say(label.empty) : say(needed ? 'Choose one' : 'None')),
      open, query: this.query, needed, domains, extra: at.endsWith('/run') ? [['lights-off', say('Every light off')]] : [],
      groups: open ? entityGroups(hass, { domains, classes: label.classes, area: this.areaOf(at) }) : [],
    });
  }

  /** The area in Home Assistant of the room that a place in the settings belongs to. */
  private areaOf(at: string) {
    const { settings } = this, [part = '', id = '', ...inside] = stepsOf(at);
    const room = part === 'rooms' ? id : part === 'plan' ? inside[2] : part === 'films' ? settings.films?.room
      : (settings[part as 'devices']?.[Number(id)] as { room?: string } | undefined)?.room;
    return settings.rooms[room ?? '']?.area;
  }

  /** A part of its own, such as an alarm. One that a home may leave out is there only once somebody sets it up. */
  private group({ at, rule, label, value }: Place, about: About) {
    const free = isFree(rule);
    return html`<fieldset><legend>${about.name}</legend>${about.hint ? html`<p class="hint">${about.hint}</p>` : ''}${value || free ? this.html(at) : ''}${
      free ? '' : value ? html`<nav class="btns"><button class="btn" data-do="f-clear" data-at=${at}>${say('Take it out')}</button></nav>`
        : html`<button class="btn" data-do="f-group" data-at=${at}>${say(label.add ?? 'Set it up')}</button>`}</fieldset>`;
  }

  /** Something was typed, picked or ticked. False when it is no field of this form. */
  input(field: FormField): boolean {
    const { name, value } = field;
    if (name === 'f-find') this.query = value;
    else if (name === 'f-fresh') this.fresh = value;
    else if (field.dataset.add) pickOne(this, name, value);
    else {
      const known = knownAt(this.settings, name);
      if (!known?.label) return false;
      this.set(name, this.read(field, { at: name, ...known, label: known.label }));
    }
    return true;
  }

  /** What a field says, as the settings have it. What can't be read stays as it was typed, and the rules say what is wrong with it. */
  private read(field: FormField, place: Place): unknown {
    const { at, rule: { sort }, label } = place, { value } = field;
    const checked = 'checked' in field && field.checked;
    this.typed = undefined;
    if (sort.is === 'flag') return checked || undefined;
    if (sort.is === 'list' && field.dataset.value !== undefined) return this.ticked(place, field.dataset.value, checked);
    if (sort.is === 'choice') return sort.values.find((one) => String(one) === value);
    if (['id', 'area', 'colour', 'entity'].includes(sort.is)) return value || undefined;
    this.typed = { at, text: value };
    if (!value.trim()) return undefined;
    if (sort.is === 'number') {
      const n = decimalNumber(value);
      return n === undefined ? value : label.metres ? Math.round(n * (this.settings.plan?.units_per_metre ?? PLAN_DEFAULTS.units_per_metre)) : n;
    }
    if (sort.is === 'numbers') {
      const all = value.trim().split(/\s/.test(value.trim()) ? /[\s;]+/ : /[;,]/).map(decimalNumber);
      return all.some((n) => n === undefined) ? value : all;
    }
    if (sort.is === 'list') return value.split('\n').map((line) => line.trim()).filter(Boolean);
    return sort.is === 'long' ? value : value.trim();
  }

  private ticked(place: Place, value: string, on: boolean) {
    const options = optionsOf(this, place).map(([id]) => id), usual = defaultsOf(place, options);
    const now = (place.value as string[] | undefined) ?? usual;
    const next = on ? [...now, value] : now.filter((one) => one !== value);
    if (!place.label.order) next.sort((a, b) => options.indexOf(a) - options.indexOf(b));
    return sameChoice(next, usual) ? undefined : next;
  }

  /** One of its own buttons was pressed. False when it is none of them. */
  act({ do: what = '', at = '', value, n, to }: DOMStringMap): boolean {
    if (!what.startsWith('f-') && what !== 'sort') return false;
    const { settings } = this;
    if (what !== 'f-open' && what !== 'f-item') this.typed = undefined;
    switch (what) {
      case 'f-open':
        this.open = this.open === at ? '' : at;
        this.query = '';
        if (this.open) this.focus = '.choices input[type=search]';
        break;
      case 'f-choose':
        this.open = '';
        this.focus = `[data-do=f-open][data-at="${at}"]`;
        this.choose(at, value || undefined);
        break;
      case 'f-item':
        this.item = this.item === at ? around(at) : at;
        break;
      case 'f-clear': this.set(at, undefined); break;
      case 'f-drop':
        this.item = around(at);
        this.host.change(withoutItem(settings, at));
        break;
      case 'f-group': this.set(at, {}); break;
      case 'f-add': this.add(at); break;
      case 'sort': this.sort(at, Number(n), Number(to)); break;
      case 'f-roles': this.host.change(rolesFound(this.hass, settings, at)); break;
      case 'f-free':
        if (addFree(this, at)) this.fresh = '';
        break;
      default: return false;
    }
    return true;
  }

  /** An entity was picked. In a list it is a new one, or none when nothing was picked. */
  choose(at: string, value: string | undefined) {
    const place = knownAt(this.settings, at);
    if (place?.rule.sort.is !== 'list') return this.set(at, value);
    const now = (place.value as string[] | undefined) ?? [];
    if (value && !now.includes(value)) this.set(at, [...now, value]);
  }


  private add(at: string) {
    const { rule, value } = knownAt(this.settings, at) ?? {}, now = (value as unknown[] | undefined) ?? [];
    if (rule?.sort.is !== 'list') return;
    this.set(at, [...now, rule.sort.item.sort.is === 'colour' ? '#ffd9a0' : {}]);
    this.item = `${at}/${now.length}`;
  }

  /** Something in the list has another place, and what was open in it stays open. */
  private sort(list: string, n: number, to: number) {
    const place = knownAt(this.settings, list), open = this.item.startsWith(`${list}/`) ? this.item.slice(list.length + 1).split('/') : undefined;
    if (!place?.label) return;
    const { rule, label, value } = place, here = { at: list, rule, label };
    const now = (value as unknown[] | undefined) ?? defaultsOf(here, optionsOf(this, here).map(([id]) => id));
    this.set(list, sorted(now, n, to));
    if (open) this.item = [list, sorted(now.map((_, i) => i), n, to).indexOf(Number(open[0])), ...open.slice(1)].join('/');
  }
}
