import { HealthSchema } from '@hd/shared';
import type { AppModule } from '../../app/types.js';

export interface HealthModuleOptions {
  version: string;
}

export const healthModule =
  ({ version }: HealthModuleOptions): AppModule =>
  (app) => {
    app.get('/api/health', { schema: { response: { 200: HealthSchema } } }, () => ({
      status: 'ok' as const,
      version,
    }));
  };
