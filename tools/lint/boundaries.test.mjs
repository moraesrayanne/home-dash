// Proves the architecture boundaries fail the lint (issue E0-04). Runs with `node --test`,
// so it does not depend on the Vitest setup of the workspaces.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();

/** Lints `code` as if it lived at `filePath` and returns the messages of the boundary rule. */
async function boundaryErrors(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.filter((m) => m.ruleId === 'no-restricted-imports');
}

const forbidden = [
  ['shared imports from web', 'packages/shared/src/x.ts', "import '@hd/web';", /any app/],
  ['shared imports from server', 'packages/shared/src/x.ts', "import '@hd/server';", /any app/],
  [
    'shared imports from agent by path',
    'packages/shared/src/x.ts',
    "import '../../../apps/agent/src/main.js';",
    /any app/,
  ],
  [
    'web imports from server',
    'apps/web/src/x.ts',
    "import '@hd/server';",
    /web must never import from server/,
  ],
  [
    'web imports server by path',
    'apps/web/src/x.ts',
    "import '../../../server/src/app.js';",
    /web must never import from server/,
  ],
  [
    'server imports from web',
    'apps/server/src/x.ts',
    "import '@hd/web';",
    /server must not import from web/,
  ],
  [
    'server imports from agent',
    'apps/server/src/x.ts',
    "import '@hd/agent';",
    /agent may only import @hd\/shared/,
  ],
  [
    'agent imports from server',
    'apps/agent/src/x.ts',
    "import '@hd/server';",
    /agent may only import @hd\/shared/,
  ],
  [
    'agent imports from web',
    'apps/agent/src/x.ts',
    "import '@hd/web';",
    /agent may only import @hd\/shared/,
  ],
  [
    'core reads files',
    'apps/server/src/core/x.ts',
    "import { readFile } from 'node:fs/promises';",
    /must not do I\/O/,
  ],
  [
    'core uses fastify',
    'apps/server/src/core/x.ts',
    "import Fastify from 'fastify';",
    /must not do I\/O/,
  ],
  [
    'core imports platform',
    'apps/server/src/core/x.ts',
    "import { db } from '../platform/db.js';",
    /stay pure/,
  ],
  [
    'core imports a module',
    'apps/server/src/core/x.ts',
    "import { s } from '../modules/tasks/service.js';",
    /stay pure/,
  ],
];

for (const [name, filePath, code, message] of forbidden) {
  test(`fails: ${name}`, async () => {
    const errors = await boundaryErrors(filePath, code);
    assert.equal(errors.length, 1, `expected one boundary error, got ${errors.length}`);
    assert.match(errors[0].message, message);
  });
}

const allowed = [
  ['web imports shared', 'apps/web/src/x.ts', "import { HealthSchema } from '@hd/shared';"],
  ['server imports shared', 'apps/server/src/x.ts', "import { HealthSchema } from '@hd/shared';"],
  ['agent imports shared', 'apps/agent/src/x.ts', "import { HealthSchema } from '@hd/shared';"],
  [
    'server outside core uses node:fs',
    'apps/server/src/platform/x.ts',
    "import { existsSync } from 'node:fs';",
  ],
  ['core imports a sibling', 'apps/server/src/core/x.ts', "import { y } from './y.js';"],
  [
    'core imports shared',
    'apps/server/src/core/x.ts',
    "import { HealthSchema } from '@hd/shared';",
  ],
];

for (const [name, filePath, code] of allowed) {
  test(`passes: ${name}`, async () => {
    assert.deepEqual(await boundaryErrors(filePath, code), []);
  });
}
