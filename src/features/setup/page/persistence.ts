// Persist one editor snapshot. The page owns the busy state, dialogs and feedback.
import { say } from '../../../core/say.ts';
import { syntaxIssue } from '../../../home/modules.ts';
import { saveSettings } from '../../../home/settings-io.ts';
import type { Ask } from '../../../home/settings-io.ts';

export type EditorChange =
  | { kind: 'save'; base: unknown; draft: unknown; checkModules: boolean }
  | { kind: 'undo'; before: unknown; after: unknown };

interface Writer {
  ask: Ask;
  current(): boolean;
  reload(): Promise<void>;
}

/** Keep the original edit base and validate exactly the snapshot that will be written. */
export async function persist(change: EditorChange, writer: Writer) {
  if (!writer.current()) return;
  const before = structuredClone(change.kind === 'save' ? change.base : change.after);
  const after = structuredClone(change.kind === 'save' ? change.draft : change.before);
  if (change.kind === 'save' && change.checkModules) {
    const broken = await syntaxIssue(after);
    if (!writer.current()) return;
    if (broken) throw new Error(say('the module {id} doesn’t run: {why}', { id: broken.id, why: broken.trouble! }));
  }
  const warning = await saveSettings(writer.ask, after, { settings: before });
  if (!writer.current()) return;
  await writer.reload();
  return writer.current() ? { before, after, warning } : undefined;
}
