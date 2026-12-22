import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
// Third-party packages stay external (resolved from node_modules at runtime);
// workspace packages (@hd/*) are TypeScript sources, so they are bundled in.
const external = Object.keys(pkg.dependencies ?? {}).filter((name) => !name.startsWith('@hd/'));

await build({
  // dist/main.js is the server; dist/cli/main.js is the account CLI (create-user, reset-password).
  entryPoints: { main: 'src/main.ts', 'cli/main': 'src/cli/main.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  external,
});
