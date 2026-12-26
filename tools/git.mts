// What Git says about the code that is about to go out.

import { execFileSync } from 'node:child_process';

export const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' }).replace(/\s+$/, ''); // keep leading spaces: git status puts the state there
const MAIN = 'origin/main';

/** Changes that are in no commit, to what goes into the cards or checks them. As sentences; none is good. */
export function uncommitted() {
  const dirty = git('status', '--porcelain', '--', 'src', 'test', 'tools', 'config', 'languages', 'home-assistant', 'hacs.json',
    '.github/workflows', 'package.json', 'package-lock.json', 'tsconfig.*.json');
  return dirty ? [`uncommitted changes: ${dirty.split('\n').map((l) => l.slice(3)).join(', ')}: commit them first`] : [];
}

/**
 * What stops code from going out: uncommitted changes, or a commit that is behind GitHub's main (it would put back older
 * code) or ahead of it (code that is not on main yet), whatever branch is checked out. Returns the problems as sentences;
 * none means it is safe.
 */
export function gitProblems() {
  const out = uncommitted();
  try {
    git('fetch', '--quiet', 'origin');
  } catch {
    out.push(`can't fetch ${MAIN}: checked against the last fetched copy`);
  }
  try {
    const [behind, ahead] = git('rev-list', '--left-right', '--count', `${MAIN}...HEAD`).split(/\s+/).map(Number);
    if (behind) out.push(`${behind} commit(s) behind ${MAIN}: git pull origin main first, or older code goes out`);
    if (ahead) out.push(`${ahead} commit(s) not on ${MAIN}: push or merge them to main first`);
  } catch {
    out.push(`no ${MAIN} to compare with: work in a clone of the GitHub repository`);
  }
  return out;
}
