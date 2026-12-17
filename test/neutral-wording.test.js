// The repository is public. No tracked file may name the tools used to plan or write the code,
// and no commit message may name a local planning tool, so new text stays neutral ("project
// rules", "planning notes"). The words live as digests in scripts/neutral-terms.js. Their local
// folders are excluded per clone in .git/info/exclude, never in a tracked ignore file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALL_DIGESTS, LOCAL_TOOL_DIGESTS, digest, termsIn } from '../scripts/neutral-terms.js';
import { messageHits, messageText } from '../scripts/check-commit-message.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// Text files only. SVG maps and flags are left out: they are third-party artwork whose region
// ids are place names (a Canadian island is called after a saint whose name is on the list).
// Lockfiles are left out: they hold third-party package names.
const TEXT = /\.(js|mjs|cjs|json|md|yml|yaml|sh|css|pug|txt|html)$|^[^.]+$|^\.[a-z-]+$/i;
const LOCKFILES = new Set(['yarn.lock', 'package-lock.json']);

function trackedTextFiles() {
  return execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((file) => file && TEXT.test(path.basename(file)) && !LOCKFILES.has(file));
}

function hits(files, digests) {
  return files.flatMap((file) =>
    readFileSync(path.join(root, file), 'utf8')
      .split('\n')
      .map((line, i) => ({ i: i + 1, line }))
      .filter(({ line }) => termsIn(line, digests).length > 0)
      .map(({ i, line }) => `${file}:${i}: ${line.trim().slice(0, 100)}`)
  );
}

test('the scan covers the real tracked files', () => {
  const files = trackedTextFiles();
  assert.ok(files.length > 50, `only ${files.length} files scanned`);
  assert.ok(files.includes('README.md'));
  assert.ok(files.includes('server.js'));
});

test('no tracked file names a planning tool or a coding assistant', () => {
  assert.deepEqual(hits(trackedTextFiles(), ALL_DIGESTS), []);
});

test('a listed word is found inside a hyphenated word and in any letter case', () => {
  const listed = new Set([digest('quill')]);
  assert.deepEqual(termsIn('see the zebra-quill notes', listed), ['quill']);
  assert.deepEqual(termsIn('Quill', listed), ['quill']);
  assert.deepEqual(termsIn('purge cursor', listed), []);
});

test('the lists keep six planning tools and four assistants', () => {
  assert.equal(LOCAL_TOOL_DIGESTS.size, 6);
  assert.equal(ALL_DIGESTS.size, 10);
});

test('the commit message check reads only what git stores', () => {
  const raw =
    'feat: add a map\n\nbody line\n# a comment line\n# ------------------------ >8 ------------------------\ndiff text\n';
  assert.equal(messageText(raw), 'feat: add a map\n\nbody line\n');
});

test('the commit message check refuses a listed word and accepts neutral wording', () => {
  // A stand-in word with its own digest, so this file names none of the listed words.
  const listed = new Set([digest('quill')]);
  assert.deepEqual(messageHits('docs: update the quill notes', listed), ['quill']);
  assert.deepEqual(messageHits('docs: update the planning notes'), []);
});

test('the commit-msg hook script accepts a neutral message', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'scratch-map-msg-'));
  try {
    const file = path.join(dir, 'COMMIT_EDITMSG');
    await writeFile(file, 'docs: describe the planning notes\n');
    // execFileSync throws on a non-zero exit, so returning means the hook accepted it.
    execFileSync(process.execPath, ['scripts/check-commit-message.js', file], { cwd: root, stdio: 'pipe' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
