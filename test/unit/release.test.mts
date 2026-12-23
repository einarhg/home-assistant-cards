// Publishing a version: what it is called, what is said about it, and when it is there.
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitProblems } from '../../tools/git.mts';
import { makeTag, newest, nextVersion, notesSince, released, repositoryOf } from '../../tools/release.mts';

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
  makeTag('v1.1.0', notes);
  assert.equal(git('tag', '--list', 'v1.1.0', '--format=%(contents:body)').trim(), notes);
});

test('it waits for GitHub, and says when there is no release', async () => {
  const run = (status: string, conclusion: string | null = null) => ({ workflow_runs: [{ status, conclusion, html_url: 'https://github.com/a/b/actions/runs/1' }] });
  const wait = async (...answers: unknown[]) => {
    const asked: string[] = [];
    let pauses = 0;
    const address = await released('a/b', 'v1.2.0', async (path) => { asked.push(path); return answers.length > 1 ? answers.shift() : answers[0]; }, async () => { pauses++; });
    return { address, pauses, asked: asked[0] };
  };
  // Nothing yet, no answer, then the tests, then the release.
  assert.deepEqual(await wait({ workflow_runs: [] }, undefined, run('queued'), run('in_progress'), run('completed', 'success')), {
    address: 'https://github.com/a/b/releases/tag/v1.2.0', pauses: 4, asked: 'a/b/actions/workflows/release.yml/runs?branch=v1.2.0&per_page=1',
  });
  await assert.rejects(wait(run('in_progress'), run('completed', 'failure')), /no release of v1\.2\.0: https:\/\/github\.com\/a\/b\/actions\/runs\/1/);
  await assert.rejects(wait(undefined), /isn't done yet/);
});

test('the Marketplace finds the file that GitHub releases', () => {
  const { filename, hide_default_branch: hidden } = JSON.parse(readFileSync('hacs.json', 'utf8')) as Record<string, unknown>;
  assert.deepEqual([filename, hidden], ['home-cards.js', true], 'the default branch has no built file');
  assert.match(readFileSync('.github/workflows/release.yml', 'utf8'), /gh release create "\$GITHUB_REF_NAME" dist\/home-cards\.js /);
});
