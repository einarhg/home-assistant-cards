// The editor for all of the settings at once, as JSON. The code of the home's private modules is in a box of its own for each: in the
// middle of JSON nobody can read it.

import { say } from '../../../core/say.ts';
import { id as moduleId } from '../../../home/rules.ts';
import type { Problem } from '../../../home/rules.ts';
import { html } from '../../../ui/html.ts';
import { NEW_MODULE, modulesHtml } from './modules.ts';
import { apart } from './read.ts';
import { linesHtml } from './status.ts';

export class Editor {
  /** What is in it while it is open: the settings, without the code of the modules. */
  text: string | null = null;
  /** That code, by the ID of the module. */
  codes: Record<string, string> = {};
  /** What to look at in a first version. */
  private questions: string[] = [];
  /** The name typed for a new module. */
  private newModule = '';

  open(settings: unknown, questions = this.questions) {
    ({ codes: this.codes, text: this.text } = apart(settings));
    this.questions = questions;
  }

  close() {
    this.text = null;
    this.codes = {};
    this.newModule = '';
    this.questions = [];
  }

  type({ value, dataset: { module } }: HTMLTextAreaElement) {
    if (module) this.codes[module] = value;
    else this.text = value;
  }
  typeName(name: string) { this.newModule = name; }

  /** A box for a new module. False when its name can't be one. */
  addModule() {
    const name = this.newModule.trim();
    const wrong: Problem[] = [];
    moduleId.check(name, '', wrong);
    if (wrong.length) return false;
    this.codes[name] ||= NEW_MODULE;
    this.newModule = '';
    return true;
  }

  html() {
    const ask = () => html`<p>${say('This is a first version. Look at these before you save, or later:')}</p>${linesHtml(this.questions)}`;
    return html`${this.questions.length ? ask() : ''}
      <textarea spellcheck="false" autocomplete="off" aria-label=${say('Settings as JSON')}>${this.text}</textarea>
      ${modulesHtml(this.codes, this.newModule)}`;
  }
}
