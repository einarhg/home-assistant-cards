// Publishing a version: what it is called, what is said about it, and when it is there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkExit } from '../check.mts';
import { gitProblems, uncommitted } from '../../tools/git.mts';
import { makeTag, newest, nextVersion, notesSince, passed, released, releaseKind, repositoryOf } from '../../tools/release.mts';

test('only the tested tag can be published, and stable releases must still be on main', () => {
  const check = (tag: string, target = 'tested', main = 'tested') => releaseKind(tag, 'tested', 'tested', target, main);
  assert.equal(check('v3.2.1'), '--latest');
  assert.equal(check('v3.2.1-test.1', 'tested', 'other'), '--prerelease');
  for (const tag of ['v', 'version', 'v2', 'v1.0.0-beta', 'v1.0.0-test.x']) assert.throws(() => check(tag), /Invalid/);
  for (const tag of ['v3.2.1', 'v3.2.1-test.1']) assert.throws(() => check(tag, 'moved'), /tested commit/);
  assert.throws(() => check('v3.2.1', 'tested', 'moved'), /main/);
  assert.throws(() => releaseKind('v3.2.1', 'tested', 'other', 'tested', 'tested'), /tested commit/);
});

test('versions count up from the newest one, by number and not by spelling', () => {
  const names = (tags: string[]) => (['patch', 'minor', 'major', 'test'] as const).map((step) => nextVersion(tags, step));
  assert.deepEqual(names([]), ['v1.0.0', 'v1.0.0', 'v1.0.0', 'v1.0.0-test.1']);
  assert.deepEqual(names(['v1.0.0-test.1', 'v1.0.0-test.10', 'v1.0.0-test.9']), ['v1.0.0', 'v1.0.0', 'v1.0.0', 'v1.0.0-test.11']);
  assert.deepEqual(names(['v1.9.0', 'v1.10.2', 'v1.2.30', 'v1.11.0-test.3', 'v1.10.0-test.8', 'vacuum', 'v2', '']), ['v1.10.3', 'v1.11.0', 'v2.0.0', 'v1.11.0-test.4']);
  assert.equal(newest(['v1.9.0', 'v1.10.2', 'v2.0.0-test.1']), 'v1.10.2', 'a test isn’t a version that homes have');
  assert.equal(newest(['']), undefined);
});

test('the repository is the one that origin is', () => {
  for (const address of ['https://github.com/some-one/their.cards.git', 'git@github.com:some-one/their.cards.git', 'https://github.com/some-one/their.cards/']) {
    assert.equal(repositoryOf(address), 'some-one/their.cards');
  }
  assert.throws(() => repositoryOf('https://example.com/some-one/cards.git'), /isn't a repository on GitHub/);
});

test('only the main branch as it is on GitHub may be released', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'card-git-'));
  const home = process.cwd();
  t.after(() => {
    process.chdir(home);
    rmSync(dir, { recursive: true, force: true });
  });
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { stdio: 'pipe' });
  let changes = 0;
  // Each says something else: the same change made twice in one second would be one and the same commit.
  const commit = () => git('commit', '--quiet', '--allow-empty', '-m', `change ${++changes}`);
  process.chdir(dir);
  git('init', '--quiet', '--bare', '-b', 'main', 'github');
  git('clone', '--quiet', 'github', 'work');
  process.chdir('work');
  git('checkout', '--quiet', '-B', 'main');
  assert.match(gitProblems().join(), /no origin\/main/);
  commit();
  git('push', '--quiet', '-u', 'origin', 'main');
  assert.deepEqual(gitProblems(), []);

  // A pushed branch in step with its own copy on GitHub, while main moved on.
  git('checkout', '--quiet', '-b', 'old');
  git('push', '--quiet', '-u', 'origin', 'old');
  assert.deepEqual(gitProblems(), [], 'the same commit as main');
  git('checkout', '--quiet', 'main');
  commit();
  assert.match(gitProblems().join(), /1 commit\(s\) not on origin\/main/);
  git('push', '--quiet');
  git('checkout', '--quiet', 'old');
  assert.match(gitProblems().join(), /1 commit\(s\) behind origin\/main/);
  commit();
  git('push', '--quiet');
  assert.equal(gitProblems().length, 2);

  git('checkout', '--quiet', 'main');
  mkdirSync('src');
  writeFileSync('src/new.ts', '');
  assert.match(gitProblems().join(), /uncommitted changes: src/);
  for (const input of ['languages', 'home-assistant', '.github/workflows']) {
    mkdirSync(input, { recursive: true });
    writeFileSync(input + '/new', '');
    assert.ok(uncommitted().join().includes(input));
  }
  writeFileSync('hacs.json', '{}');
  assert.ok(uncommitted().join().includes('hacs.json'));
});

test('it says what is new since the last version, and keeps it in the tag', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'card-release-'));
  const home = process.cwd();
  t.after(() => {
    process.chdir(home);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  const git = (...args: string[]) => execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { encoding: 'utf8' });
  git('init', '--quiet');
  git('commit', '--quiet', '--allow-empty', '-m', 'Begin');
  assert.equal(notesSince(undefined), 'The first release.');
  git('tag', 'v1.0.0');
  assert.equal(notesSince('v1.0.0'), '');
  git('commit', '--quiet', '--allow-empty', '-m', 'Show the moon\n\nIt was missing.');
  git('commit', '--quiet', '--allow-empty', '-m', '#1 of the lamps works');
  assert.equal(notesSince('v1.0.0'), '- #1 of the lamps works\n- Show the moon');
  // Notes that somebody wrote have headings, and Git takes a line with # for a comment. The workflow reads them like this.
  const notes = '## New\n\n- The moon, “full”\n\n## Mended\n\n- A lamp';
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  const tested = git('rev-parse', 'HEAD').trim();
  makeTag('v1.1.0', notes, tested);
  git('commit', '--quiet', '--allow-empty', '-m', 'Another change');
  assert.throws(() => makeTag('v1.2.0', notes, tested), /HEAD changed/);
  assert.equal(git('tag', '--list', 'v1.2.0'), '');
  assert.equal(git('tag', '--list', 'v1.1.0', '--format=%(contents:body)').trim(), notes);
});

test('it waits for GitHub, also when that stops answering, and says when there is no release', async () => {
  const run = (status: string, conclusion: string | null = null) => ({ workflow_runs: [{ status, conclusion, html_url: 'https://github.com/a/b/actions/runs/1' }] });
  /** The release is there after so many pauses, and the API gives these answers one after another, then the last one again. */
  const wait = async (out: number, ...answers: unknown[]) => {
    const asked: string[] = [];
    let pauses = 0;
    const github = {
      has: async (repository: string, tag: string) => { assert.deepEqual([repository, tag], ['a/b', 'v1.2.0']); return pauses >= out; },
      ask: async (path: string) => { asked.push(path); return answers.length > 1 ? answers.shift() : answers[0]; },
    };
    const address = await released('a/b', 'v1.2.0', github, async () => { pauses++; }).catch((error: Error) => error.message);
    return { address, pauses, asked };
  };
  const there = 'https://github.com/a/b/releases/tag/v1.2.0', question = 'a/b/actions/workflows/release.yml/runs?branch=v1.2.0&per_page=1';
  assert.deepEqual(await wait(9, { workflow_runs: [] }, run('queued'), run('in_progress')), { address: there, pauses: 9, asked: [question, question, question] });
  assert.deepEqual((await wait(10, undefined)).address, there, 'the API had 60 questions in the last hour');
  assert.deepEqual((await wait(Infinity, run('in_progress'), run('completed', 'success'))).address, there, 'the API knows first');

  const failed = await wait(Infinity, run('in_progress'), undefined, run('completed', 'failure'));
  assert.match(failed.address, /no release of v1\.2\.0: https:\/\/github\.com\/a\/b\/actions\/runs\/1/);
  assert.equal(failed.pauses, 8);
  assert.match((await wait(Infinity, run('in_progress'))).address, /isn't done yet/);
  const silent = await wait(Infinity, undefined);
  assert.match(silent.address, /GitHub doesn't say why.*github\.com\/a\/b\/actions/);
  assert.deepEqual([silent.pauses, silent.asked.length], [40, 10], 'twenty minutes take ten of the sixty questions');
});

test('nothing goes out before GitHub’s tests of that commit have passed', async () => {
  const run = (status: string, conclusion: string | null = null) => ({ workflow_runs: [{ status, conclusion, html_url: 'https://github.com/a/b/actions/runs/1' }] });
  const wait = async (...answers: unknown[]) => {
    const asked: string[] = [];
    let pauses = 0;
    const github = { ask: async (path: string) => { asked.push(path); return answers.length > 1 ? answers.shift() : answers[0]; } };
    const said = await passed('a/b', 'c0ffee1234', github, async () => { pauses++; }).then(() => 'passed', (error: Error) => error.message);
    return { said, pauses, asked };
  };
  const question = 'a/b/actions/workflows/test.yml/runs?head_sha=c0ffee1234&branch=main&event=push&per_page=1';
  assert.deepEqual(await wait(run('completed', 'success')), { said: 'passed', pauses: 0, asked: [question] }, 'no wait when they are done');
  assert.deepEqual(await wait({ workflow_runs: [] }, undefined, run('in_progress'), run('completed', 'success')), { said: 'passed', pauses: 3, asked: Array(4).fill(question) });
  for (const conclusion of ['failure', 'cancelled', 'timed_out']) {
    assert.match((await wait(run('in_progress'), run('completed', conclusion))).said, /c0ffee1 haven't passed: https:\/\/github\.com\/a\/b\/actions\/runs\/1/);
  }
  const silent = await wait(undefined);
  assert.match(silent.said, /doesn't say.*github\.com\/a\/b\/actions/, 'silence isn’t a pass');
  assert.deepEqual([silent.pauses, silent.asked.length], [29, 30], 'half of the sixty questions of an hour');
});

test('the Marketplace finds the file that GitHub releases', () => {
  const { filename, hide_default_branch: hidden } = JSON.parse(readFileSync('hacs.json', 'utf8')) as Record<string, unknown>;
  assert.deepEqual([filename, hidden], ['home-cards.js', true], 'the default branch has no built file');
  assert.match(readFileSync('.github/workflows/release.yml', 'utf8'), /gh release create "\$GITHUB_REF_NAME" dist\/home-cards\.js /);
});

test('a check only passes after a normal exit with code zero', () => {
  assert.equal(checkExit('tests', 0, null), undefined);
  assert.match(checkExit('tests', 1, null)!.message, /failed/);
  assert.match(checkExit('tests', null, 'SIGTERM')!.message, /SIGTERM/);
});
