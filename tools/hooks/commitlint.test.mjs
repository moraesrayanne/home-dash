// Proves the commit-msg rules accept Conventional Commits and refuse the rest (issue E0-06).
// Runs with `node --test`, so it does not depend on the Vitest setup of the workspaces.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const cli = 'node_modules/@commitlint/cli/cli.js';

/** Runs commitlint on `message` (via stdin) and returns its exit status and output. */
function lint(message) {
  const r = spawnSync(process.execPath, [cli], { input: message, encoding: 'utf8' });
  return { status: r.status, output: r.stdout + r.stderr };
}

test('accepts a Conventional Commit', () => {
  assert.equal(lint('feat: add calendar provider\n').status, 0);
  assert.equal(lint('fix(server): handle empty agenda\n').status, 0);
});

test('refuses a message that is not a Conventional Commit', () => {
  const r = lint('added some stuff\n');
  assert.notEqual(r.status, 0);
  assert.match(r.output, /type-empty|subject-empty/);
});

test('refuses a type outside the project list', () => {
  const r = lint('feature: add calendar provider\n');
  assert.notEqual(r.status, 0);
  assert.match(r.output, /type-enum/);
});

test('refuses an empty description', () => {
  assert.notEqual(lint('feat:\n').status, 0);
});
