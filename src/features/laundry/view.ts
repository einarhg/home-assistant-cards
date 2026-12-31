// An appliance's section: its state, program and what the program allows, and its buttons.

import type { HassStates } from '../../core/ha.ts';
import { attrOf, stateOf } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { armedAttributes, armedKey, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { optionHtml } from '../../ui/option.ts';
import { applianceColour, applianceSvg, choicesOf, isWaiting, offerOf, readAppliance, statusWord, timeLeft, wordsOf } from '../../devices/appliance/index.ts';
import type { Appliance, ApplianceState, Press, ProgramChoice } from '../../devices/appliance/index.ts';

export interface LaundryView {
  /** A choice as it is shown: one just picked, else the state. */
  shown(id: string): string;
  /** A program just picked, before the appliance has it. */
  program?: string | undefined;
  /** The appliance is loading a new program. */
  loading: boolean;
  /** The button that waits for its second tap. */
  armed: string | null;
}

export function laundrySection(hass: HassStates | undefined, appliance: Appliance, x: LaundryView) {
  const st = readAppliance(hass, appliance);
  const busy = st.running || st.paused || st.scheduled;
  const [program, ...others] = choicesOf(hass, appliance, busy ? undefined : x.program);
  const picked = program?.options.find(({ value }) => value === (x.program ?? x.shown(program.id)));
  const name = busy || !program ? st.program : picked?.label ?? '';
  // Its switch is beside its state, and so is the only button of one without a switch.
  const power = powerButton(hass, appliance, x.armed), rest = buttons(hass, appliance, st, x.armed);
  const beside = !power && rest.length === 1 ? rest.pop()! : power;
  return html`${head(appliance, st, name, !!program, isWaiting(hass, appliance), beside)}
    ${banners(hass, appliance, st)}
    ${program && !st.off ? programs(appliance, st, x, program, others, !!picked) : ''}
    ${rest.length ? html`<div class="wctl">${rest}</div>` : ''}`;
}

/** The machine with its state, its program with what is left, and its switch (`beside`). */
function head(appliance: Appliance, st: ApplianceState, program: string, choosable: boolean, waiting: boolean, beside: Html | '') {
  const words = wordsOf(appliance);
  const color = applianceColour(st, '#9aa6c0');
  const status = statusWord(appliance, st);
  const left = timeLeft(st.secondsLeft);
  const line = [
    program, st.running && left && say('{time} left', { time: left }), st.running && st.progress && `${Math.round(st.progress)}%`,
  ].filter(Boolean).join(' · ');
  const bar = () => html`<div class="bar wbar"><i style="width:${st.progress}%;background:${color}"></i></div>`;
  const cycles = () => sayCount(Number(st.cycles), '{n} cycle|{n} cycles', { n: st.cycles! });
  return html`<div class="wtop">${applianceSvg(appliance, st, { colour: color, waiting })}
      <div class="vt" data-a="info" data-e=${appliance.entity} role="button" tabindex="0">
      <div class="sub">${words.section}${st.cycles ? ` · ${cycles()}` : ''}</div>
      <div class="big" style="color:${color}">${status}</div>
      <div class="sub">${line || (st.off || !choosable ? '' : say('Pick a program'))}</div></div>${beside}</div>
    ${st.running || st.paused ? bar() : ''}`;
}

/** A finished load still inside, and what the appliance reports as wrong. */
function banners(hass: HassStates | undefined, appliance: Appliance, st: ApplianceState) {
  const words = wordsOf(appliance);
  const troubles = (appliance.problems ?? []).filter((id) => stateOf(hass, id) === 'on')
    .map((id) => String(attrOf(hass, id, 'friendly_name') || id).replace(/^.*?(?:washer|dryer|dishwasher) /i, ''));
  const waiting = () => html`<div class="ban warn">${haIcon('mdi:basket-unfill')}<div><b>${words.waiting}</b>${words.inside}</div>
    <button class="btn" data-a="emptied" data-w=${appliance.id}>${say('Mark emptied')}</button></div>`;
  const trouble = () => html`<div class="ban bad">${haIcon('mdi:alert-circle')}
    <div><b>${say('{name} needs attention', { name: appliance.name })}</b>${troubles.join(', ')}</div></div>`;
  return html`${isWaiting(hass, appliance) && !st.running ? waiting() : ''}${troubles.length ? trouble() : ''}`;
}

/** The program, what it allows, and why something can't be chosen now. */
function programs({ id, name }: Appliance, st: ApplianceState, x: LaundryView, program: ProgramChoice, others: ProgramChoice[], picked: boolean) {
  const busy = st.running || st.paused || st.scheduled;
  const locked = busy;
  const updating = !!x.program || x.loading;
  const prompt = locked ? '–' : say(updating ? 'Updating…' : !picked ? 'Pick a program first' : 'Choose');
  const now = others.map((choice) => {
    const value = x.shown(choice.id), says = choice.fixed ?? choice.options.find((one) => one.value === value)?.label;
    return says && picked ? `${choice.name} ${says}` : choice.name;
  }).join(' · ');
  const note = busy ? say('Settings are locked while it is running') : updating ? say('Waiting for the machine to load the program…') : '';
  const list = (choice: ProgramChoice, placeholder: string, disabled: boolean) =>
    html`<label class="lbl" for=${`pick-${choice.id}`}>${choice.name}</label>${select(id, name, choice, x.shown(choice.id), placeholder, disabled)}`;
  return html`${list(program, say('Choose program'), locked)}
    ${others.length ? html`<details class="finer"><summary>${now}</summary><div class="grid2">${
      others.map((choice) => html`<div>${list(choice, prompt, locked || updating)}</div>`)}</div></details>` : ''}
    ${note ? html`<span class="note">${note}</span>` : ''}`;
}

/** Its switch: on, or a word that turns it on. */
function powerButton(hass: HassStates | undefined, appliance: Appliance, armed: string | null) {
  const offer = offerOf(hass, appliance, 'power');
  if (!offer) return '';
  const away = offer.away ? ' dis' : '', name = say('Power [button]'), waits = offer.twice && armed === armedKey('power', offer.does);
  const data = { 'data-a': 'wpower', 'data-to': offer.to, 'data-w': appliance.id };
  return offer.to === 'on' ? html`<button class="btn${away}" ${attributes(data)}>${haIcon('mdi:power')}${say('Turn on')}</button>`
    : html`<button class="btn round ${waits ? 'arm' : 'on'}${away}" ${attributes({ ...data, ...armedAttributes(waits, name) })}
      title=${waits ? say('Tap again: {name}', { name }) : name}>${haIcon(waits ? 'mdi:alert' : 'mdi:power')}</button>`;
}

/** What else can be asked of the appliance now. */
function buttons(hass: HassStates | undefined, appliance: Appliance, st: ApplianceState, armed: string | null): Html[] {
  const button = (press: Press, icon: string, name: string, sure = '') => {
    const offer = offerOf(hass, appliance, press);
    if (!offer) return '';
    const waits = offer.twice && armed === armedKey(press, offer.does);
    const text = sure ? (waits ? sure : name) : offer.twice ? twoTapName(waits, name) : name;
    return html`<button class="btn${offer.away ? ' dis' : ''}${waits ? ' arm' : ''}" data-a="w${press}" data-w=${appliance.id}
      ${attributes(sure ? {} : armedAttributes(waits, name))}>${haIcon(`mdi:${waits ? 'alert' : icon}`)}${text}</button>`;
  };
  return [
    button('start', 'play', say(st.paused ? 'Resume' : 'Start')), button('pause', 'pause', say('Pause')),
    button('stop', 'stop', say('Stop'), say('Confirm stop')),
  ].filter((one) => one !== '');
}

/** A list for one choice, or what the program says instead. Its name has the appliance too: a home may have two with the same choices. */
function select(id: string, appliance: string, { id: entity, name, options, fixed }: ProgramChoice, value: string, placeholder: string, disabled: boolean) {
  const known = options.some((o) => o.value === value);
  return html`<select id=${`pick-${entity}`} aria-label=${`${appliance}: ${name}`} data-sel=${entity} data-w=${id}
    ?disabled=${disabled || !options.length || !!fixed}>
    ${fixed || !known ? optionHtml('', fixed || placeholder, true, true) : ''}${
    fixed ? '' : options.map((o) => optionHtml(o.value, o.label, o.value === value))}</select>`;
}
