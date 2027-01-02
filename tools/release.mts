// Publishes a version of the cards on GitHub, from where Home Assistant's Marketplace installs it:
//   1. checks that what goes out is main as it is on GitHub (git.mts), and runs every test here, while it waits until GitHub's
//      tests of the same commit have passed, which are in more browsers (.github/workflows/test.yml),
//   2. pushes a tag with the new version and what is new in it: the notes you wrote, or else the first line of each commit,
//   3. waits while GitHub builds the release, looks whether it draws, and publishes it (.github/workflows/release.yml).
//
//   npm run release                    say what is new, and what the next version would be called. Publishes nothing
//   npm run release -- patch           a mistake is mended:                    1.2.3 -> 1.2.4
//   npm run release -- minor           something is new:                       1.2.3 -> 1.3.0
//   npm run release -- major           homes have to change something:         1.2.3 -> 2.0.0
//   npm run release -- test            to try something out, from any branch:  1.2.3 -> 1.3.0-test.1
//   npm run release -- minor notes.md  the same, with the notes in that file
//
// Everybody can see a release, and it can't be taken back from those who installed it: only when the owner says so.

import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isRecord } from '../src/home/rules.ts';
import { git, gitProblems, uncommitted } from './git.mts';

const STEPS = ['patch', 'minor', 'major', 'test'] as const;
type Step = typeof STEPS[number];
const isStep = (value: string | undefined): value is Step => STEPS.some((step) => step === value);

interface Version { major: number; minor: number; patch: number; test?: number | undefined }
function readVersion(tag: string): Version | undefined {
  const [, major, minor, patch, test] = /^v(\d+)\.(\d+)\.(\d+)(?:-test\.(\d+))?$/.exec(tag) ?? [];
  return major === undefined ? undefined : { major: Number(major), minor: Number(minor), patch: Number(patch), test: test === undefined ? undefined : Number(test) };
}

/** The publication checks use the same grammar as the local release command. */
export function releaseKind(tag: string, tested: string, built: string, target: string, main: string) {
  const version = readVersion(tag);
  if (!version) throw new Error('Invalid release tag');
  if (!tested || tested !== built || built !== target) throw new Error('The tag and checkout must point to the tested commit');
  if (version.test !== undefined) return '--prerelease';
  if (main !== built) throw new Error('Only the current tip of main can be published');
  return '--latest';
}

/** The newest version among these tags that isn't a test. */
function newestOf(tags: readonly string[]) {
  const versions = tags.flatMap((tag) => readVersion(tag) ?? []).filter(({ test }) => test === undefined);
  return versions.sort((a, b) => a.major - b.major || a.minor - b.minor || a.patch - b.patch).at(-1);
}
const nameOf = ({ major, minor, patch }: Version) => `v${major}.${minor}.${patch}`;
export function newest(tags: readonly string[]) {
  const last = newestOf(tags);
  return last && nameOf(last);
}

/** What the next version is called. The first one is v1.0.0, however big the step. A test is one of the next minor version. */
export function nextVersion(tags: readonly string[], step: Step) {
  const last = newestOf(tags);
  const { major, minor, patch } = last ?? { major: 1, minor: 0, patch: 0 };
  const next = !last ? 'v1.0.0' : step === 'major' ? `v${major + 1}.0.0` : step === 'patch' ? `v${major}.${minor}.${patch + 1}` : `v${major}.${minor + 1}.0`;
  if (step !== 'test') return next;
  const tests = tags.filter((tag) => tag.startsWith(`${next}-test.`)).map((tag) => readVersion(tag)?.test ?? 0);
  return `${next}-test.${Math.max(0, ...tests) + 1}`;
}

/** What is new since a version, a line for each commit. Home Assistant shows it beside the update. */
export const notesSince = (last: string | undefined) => (last ? git('log', '--no-merges', '--format=- %s', `${last}..HEAD`) : 'The first release.');

/** Makes the tag, with the notes as they are: Git would leave out their headings, which look like its own comments. */
export function makeTag(tag: string, notes: string, tested: string) {
  if (git('rev-parse', 'HEAD') !== tested) throw new Error('HEAD changed while testing. Start the release again.');
  execFileSync('git', ['tag', '--annotate', tag, '--cleanup=whitespace', '--file=-', tested], { input: `${tag}\n\n${notes}\n` });
}

/** Owner and name of the repository on GitHub that `origin` is. */
export function repositoryOf(address: string) {
  const found = /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(address)?.[1];
  if (!found) throw new Error(`origin isn't a repository on GitHub: ${address}`);
  return found;
}

/** What GitHub says without a login. */
const github = {
  /** Whether a release is there, with its file. There is no limit to this. */
  async has(repository: string, tag: string) {
    const { filename } = JSON.parse(readFileSync('hacs.json', 'utf8')) as { filename: string };
    try {
      const file = `https://github.com/${repository}/releases/download/${tag}/${filename}`;
      return (await fetch(file, { method: 'HEAD', signal: AbortSignal.timeout(15000) })).ok;
    } catch {
      return false;
    }
  },
  /** Nothing when it doesn't answer now, or has no such thing yet. It takes 60 questions an hour from everybody behind one connection. */
  async ask(path: string): Promise<unknown> {
    try {
      const answer = await fetch(`https://api.github.com/repos/${path}`, { signal: AbortSignal.timeout(15000) });
      return answer.ok ? await answer.json() : undefined;
    } catch {
      return undefined;
    }
  },
};
/** How many times to ask how the tests of a commit go, two minutes apart: an hour, after which GitHub answers again whatever was asked before. */
const QUESTIONS = 30;

/** Waits until GitHub's tests of a commit on main have passed. */
export async function passed(repository: string, commit: string, { ask }: Pick<typeof github, 'ask'> = github,
  pause = () => new Promise<void>((go) => { setTimeout(go, 120e3); })) {
  for (let asked = 0; asked < QUESTIONS; asked++) {
    if (asked) await pause();
    const answer = await ask(`${repository}/actions/workflows/test.yml/runs?head_sha=${commit}&branch=main&event=push&per_page=1`);
    const run: unknown = isRecord(answer) && Array.isArray(answer.workflow_runs) ? answer.workflow_runs[0] : undefined;
    if (!isRecord(run) || run.status !== 'completed') continue;
    if (run.conclusion === 'success') return;
    throw new Error(`GitHub's tests of ${commit.slice(0, 7)} haven't passed: ${run.html_url}`);
  }
  throw new Error(`GitHub doesn't say that its tests of ${commit.slice(0, 7)} have passed. Look at https://github.com/${repository}/actions`);
}

/** Runs every test on this computer. */
function testHere() {
  const env = { ...process.env };
  delete env.HA_TOKEN;
  return new Promise<void>((resolve, reject) => {
    spawn(process.execPath, ['test/check.mts'], { stdio: 'inherit', env }).on('error', reject)
      .on('close', (code, signal) => (code === 0 && !signal ? resolve() : reject(new Error(`the tests here failed (${signal ?? code})`))));
  });
}

/** How many times to look for the release, half a minute apart, and at every how many of them to ask how its tests go: that has a limit. */
const LOOKS = 40, SELDOM = 4;

/** Waits until GitHub has made the release, and gives its address. The release says itself that it is there, but not that there will be none. */
export async function released(repository: string, tag: string, { has, ask } = github, pause = () => new Promise<void>((go) => { setTimeout(go, 30e3); })) {
  let heard = false;
  for (let looked = 0; looked < LOOKS; looked++) {
    if (await has(repository, tag)) return `https://github.com/${repository}/releases/tag/${tag}`;
    const answer = looked % SELDOM ? undefined : await ask(`${repository}/actions/workflows/release.yml/runs?branch=${tag}&per_page=1`);
    const run: unknown = isRecord(answer) && Array.isArray(answer.workflow_runs) ? answer.workflow_runs[0] : undefined;
    heard ||= isRecord(run);
    if (isRecord(run) && run.status === 'completed') {
      if (run.conclusion === 'success') return `https://github.com/${repository}/releases/tag/${tag}`;
      throw new Error(`GitHub made no release of ${tag}: ${run.html_url}\nThat page says why. Mend it and publish the next version, or if only GitHub's machine was slow, run it again there.\nThe tag alone does nothing: nobody is offered it`);
    }
    await pause();
  }
  throw new Error(`${heard ? 'GitHub isn\'t done yet' : 'There is no release yet, and GitHub doesn\'t say why: it may have had 60 questions in the last hour'}.`
    + ` Look at https://github.com/${repository}/actions`);
}

async function main() {
  const [step, file, ...more] = process.argv.slice(2);
  if (more.length || step !== undefined && !isStep(step)) {
    throw new Error(`expected one of ${STEPS.join(', ')}, and a file with notes if you wrote some, or nothing to see what is new`);
  }
  const written = file === undefined ? undefined : readFileSync(file, 'utf8').trim();
  if (written === '') throw new Error(`${file} is empty`);
  git('fetch', '--quiet', '--tags', 'origin');
  const tested = git('rev-parse', 'HEAD');
  const tags = git('tag', '--list', 'v*').split('\n');
  const last = newest(tags);
  const notes = notesSince(last);
  // A test version may come from any branch: that is what it is for.
  const problems = step === 'test' ? uncommitted() : gitProblems();
  if (step === undefined) {
    console.log(`${last ? `New since ${last}` : 'Nothing is released yet'}:\n${notes || '(nothing)'}\n`);
    for (const each of STEPS) console.log(`npm run release -- ${each.padEnd(6)} ${nextVersion(tags, each)}`);
    if (problems.length) console.log(`\nNot now:\n  ${problems.join('\n  ')}`);
    return;
  }
  if (problems.length) throw new Error(`not releasing:\n  ${problems.join('\n  ')}`);
  if (!notes) throw new Error(`nothing is new since ${last}`);
  const repository = repositoryOf(git('remote', 'get-url', 'origin'));
  const tag = nextVersion(tags, step);
  // GitHub tests what is pushed to main. A test version may be of something else, and is then tested when GitHub makes it.
  const onGitHub = step === 'test' ? undefined : passed(repository, tested);
  onGitHub?.catch(() => {}); // it is thrown below, once the tests here are done
  await testHere();
  if (onGitHub) console.log('\nThe tests here have passed. Waiting for those on GitHub…');
  await onGitHub;

  const changed = step === 'test' ? uncommitted() : gitProblems();
  if (changed.length) throw new Error(changed.join('\n'));
  makeTag(tag, written ?? notes, tested);
  try {
    git('push', '--quiet', 'origin', `refs/tags/${tag}`);
  } catch (error) {
    git('tag', '--delete', tag);
    throw error;
  }
  console.log(`\n${tag} is on GitHub. It makes the release now, in a few minutes…`);
  const address = await released(repository, tag);
  console.log(`released  ${address}

${step === 'test' ? 'No home is offered it' : 'Homes are offered it within two days, under Settings > Updates'}. To install it at once, through ha-mcp:
  ha_manage_hacs(action="update_information", repository_id="${repository}")
  ha_manage_hacs(action="download", repository_id="${repository}", version="${tag}")`);
}

// Run only when started as a script (tests import the functions above).
if (/release\.mts$/.test(process.argv[1] || '')) {
  main().catch((error: unknown) => {
    console.error(`release: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  });
}
