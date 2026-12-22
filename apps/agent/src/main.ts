import { HealthSchema } from '@hd/shared';
import pkg from '../package.json' with { type: 'json' };

// Placeholder: the real collectors and the WebSocket link arrive in E14.
const hello = HealthSchema.parse({ status: 'ok', version: pkg.version });
console.log(`@hd/agent ${hello.version}`);
