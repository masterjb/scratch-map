// commit-msg hook (.githooks/commit-msg): refuses a commit message that names a local planning
// or workflow tool, so the public history keeps neutral wording. Git's comment lines and
// everything below the scissors line of `git commit -v` are not part of the message.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LOCAL_TOOL_DIGESTS, termsIn } from './neutral-terms.js';

const SCISSORS = '# ------------------------ >8 ------------------------';

/** The message as git stores it: without comment lines and without the diff below the scissors. */
export function messageText(raw) {
  const cut = raw.indexOf(SCISSORS);
  return (cut === -1 ? raw : raw.slice(0, cut))
    .split('\n')
    .filter((line) => !line.startsWith('#'))
    .join('\n');
}

/** Distinct listed terms in the message. */
export function messageHits(raw, digests = LOCAL_TOOL_DIGESTS) {
  return [...new Set(termsIn(messageText(raw), digests))];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const hits = messageHits(readFileSync(process.argv[2], 'utf8'));
  if (hits.length > 0) {
    console.error(
      `ERROR: the commit message names a local tool (${hits.join(', ')}). Use neutral wording, ` +
        'for example "planning notes" or "project rules".'
    );
    process.exit(1);
  }
}
