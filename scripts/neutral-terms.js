// Words that tracked files and commit messages must not contain: this public repository keeps
// neutral wording ("planning notes", "project rules") for the tools used to plan and write it.
// The words are stored as SHA-256 digests of the lower-case word, so this file does not spell
// them out itself. Used by test/neutral-wording.test.js and the commit-msg hook
// (scripts/check-commit-message.js).
import { createHash } from 'node:crypto';

export const digest = (term) => createHash('sha256').update(term.toLowerCase()).digest('hex');

/** Local planning and workflow tools: allowed in no tracked file and in no commit message. */
export const LOCAL_TOOL_DIGESTS = new Set([
  '0357513deb903a056e74a7e475247fc1ffe31d8be4c1d4a31f58dd47ae484100',
  '69bfe1e6e44821df7f8a0927bd7e61ef208fdb25deaa4353450bc3fb904abd52',
  '598f7a741a1e3a05654d346033571fda567af6dc2bf099b34b930171519d995f',
  'c405d32b3ac29deec39351b61631f020290a0ef897e64be15c524fb3d298360c',
  'b2bafec94691622980343dfcd8c97c3e703b039db4e99528036947aee743d492',
  '05a8cc4e30cca4257e9c0776e08ddd1847da33c377077c0a774f1d073e50aa6c'
]);

/** Coding assistant names: allowed in no tracked file. */
export const ASSISTANT_DIGESTS = new Set([
  'c857d09db23e6822e3600bc06ad8d58f92ed62bc8efd81c753f77048662cb97d',
  'c70eca6b0f88f44d81a41311647e50fda1ac454ec04ffd442b0eb4743a993131',
  '3ea125d0bff386e6754b3782b300016fc79a9cf8f8669c0a5c3db64467ddb681',
  '60965168ce762e949600281ba6d01fee136e5b6e8257b1f216f9025ed324474c'
]);

export const ALL_DIGESTS = new Set([...LOCAL_TOOL_DIGESTS, ...ASSISTANT_DIGESTS]);

/** Lower-case words of `text`; a word joined by `-` or `_` also yields its parts. */
export function words(text) {
  const out = [];
  for (const word of text.toLowerCase().match(/[a-z0-9]+(?:[-_][a-z0-9]+)*/g) ?? []) {
    out.push(word);
    if (/[-_]/.test(word)) out.push(...word.split(/[-_]/));
  }
  return out;
}

const seen = new Map();

/** The words of `text` whose digest is in `digests` (each word's digest is computed once). */
export function termsIn(text, digests) {
  return words(text).filter((word) => {
    if (!seen.has(word)) seen.set(word, digest(word));
    return digests.has(seen.get(word));
  });
}
