// What Git says about the code that is about to go out.

import { execFileSync } from 'node:child_process';

export const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).replace(/\s+$/, ''); // keep leading spaces: git status puts the state there
const MAIN = 'origin/main';

/**
 * What stops a deploy: uncommitted changes to what goes into the cards, or a commit that is behind GitHub's
 * main (it would put back older code that another session deployed) or ahead of it (code that is not on
 * main yet), whatever branch is checked out. Returns the problems as sentences; none means it is safe.
 */
export function gitProblems() {
  const out: string[] = [];
  const dirty = git('status', '--porcelain', '--', 'src', 'test', 'tools', 'config', 'package.json', 'package-lock.json', 'tsconfig.*.json');
  if (dirty) out.push(`uncommitted changes: ${dirty.split('\n').map((l) => l.slice(3)).join(', ')}: commit them first`);
  try {
    git('fetch', '--quiet', 'origin');
  } catch {
    out.push(`can't fetch ${MAIN}: checked against the last fetched copy`);
  }
  try {
    const [behind, ahead] = git('rev-list', '--left-right', '--count', `${MAIN}...HEAD`).split(/\s+/).map(Number);
    if (behind) out.push(`${behind} commit(s) behind ${MAIN}: git pull origin main first, or this deploy puts back older code`);
    if (ahead) out.push(`${ahead} commit(s) not on ${MAIN}: push or merge them to main first`);
  } catch {
    out.push(`no ${MAIN} to compare with: deploy from a clone of the GitHub repository`);
  }
  return out;
}
