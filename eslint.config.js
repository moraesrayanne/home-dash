// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Architecture boundaries (docs/folder-structure.md, "Fronteiras").
 * Each helper builds the `no-restricted-imports` patterns for one layer. Both the package name
 * (`@hd/server`) and a relative path that climbs into the app folder are blocked.
 */
const appGroup = (app, message) => ({
  group: [`@hd/${app}`, `@hd/${app}/**`, `**/apps/${app}`, `**/apps/${app}/**`, `**/${app}/src/**`],
  message,
});

const BOUNDARY = {
  shared: ['shared must not import from any app (web, server, agent). It only holds contracts.'],
  web: 'web must never import from server: share contracts through @hd/shared.',
  server: 'server must not import from web: share contracts through @hd/shared.',
  agent: 'agent may only import @hd/shared, never another app.',
};

const sharedRestrictions = ['web', 'server', 'agent'].map((app) =>
  appGroup(app, BOUNDARY.shared[0]),
);
const webRestrictions = [appGroup('server', BOUNDARY.web), appGroup('agent', BOUNDARY.agent)];
const serverRestrictions = [appGroup('web', BOUNDARY.server), appGroup('agent', BOUNDARY.agent)];
const agentRestrictions = [appGroup('web', BOUNDARY.agent), appGroup('server', BOUNDARY.agent)];

// server/core is pure: no I/O, no framework, no platform/modules (docs/folder-structure.md).
const IO_MODULES = [
  'fs',
  'fs/promises',
  'net',
  'http',
  'https',
  'http2',
  'dgram',
  'dns',
  'tls',
  'child_process',
  'worker_threads',
  'cluster',
  'os',
  'readline',
  'stream',
  'sqlite',
];
const coreRestrictions = [
  ...serverRestrictions,
  {
    group: ['**/platform', '**/platform/**', '**/modules', '**/modules/**', '**/cli', '**/cli/**'],
    message: 'server core must stay pure: it cannot import platform/, modules/ or cli/.',
  },
  {
    group: [...IO_MODULES.flatMap((m) => [m, `node:${m}`]), 'fastify', 'fastify/**', '@fastify/*'],
    message: 'server core must not do I/O: move this to platform/ or a module and pass data in.',
  },
];

const restrict = (patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

export default tseslint.config(
  { ignores: ['**/dist/**', '**/coverage/**', '**/node_modules/**', '.yarn/**', '.claude/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // React, hooks and accessibility: web only.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { react, 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
  { ...jsxA11y.flatConfigs.recommended, files: ['apps/web/**/*.{ts,tsx}'] },

  // Layer boundaries.
  { files: ['packages/shared/**/*.ts'], rules: restrict(sharedRestrictions) },
  { files: ['apps/web/**/*.{ts,tsx}'], rules: restrict(webRestrictions) },
  { files: ['apps/server/**/*.ts'], rules: restrict(serverRestrictions) },
  { files: ['apps/server/src/core/**/*.ts'], rules: restrict(coreRestrictions) },
  { files: ['apps/agent/**/*.ts'], rules: restrict(agentRestrictions) },

  // Build scripts and config files run in Node.
  { files: ['**/*.mjs', '**/*.config.{js,ts}'], languageOptions: { globals: globals.node } },

  // Must stay last: turns off every rule that fights with Prettier.
  prettier,
);
