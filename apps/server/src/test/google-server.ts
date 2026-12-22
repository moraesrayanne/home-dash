import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { vi } from 'vitest';
import {
  GOOGLE_REVOKE_URL,
  GOOGLE_SCOPES,
  GOOGLE_TOKEN_URL,
} from '../modules/google/google-oauth-client.js';

export const mswServer = setupServer();

export const ALL_SCOPES = Object.values(GOOGLE_SCOPES).join(' ');

type Answer = () => Response | Promise<Response>;

/**
 * Fake of Google's token and revocation endpoints. Every value is synthetic and starts with
 * `SECRET`, so a test can look for leaks.
 */
export function createFakeGoogle() {
  let count = 0;
  const google = {
    scope: ALL_SCOPES,
    /** Replaces the answer of the token endpoint. */
    token: vi.fn<(form: URLSearchParams) => Response | Promise<Response>>(),
    revoke: vi.fn<(form: URLSearchParams) => Response | Promise<Response>>(() =>
      HttpResponse.json({}),
    ),
    grant: (extra: Record<string, unknown> = {}) => {
      count += 1;
      return HttpResponse.json({
        access_token: `SECRET-access-${count}`,
        expires_in: 3599,
        scope: google.scope,
        token_type: 'Bearer',
        ...extra,
      });
    },
    error:
      (code: string, status = 400): Answer =>
      () =>
        HttpResponse.json({ error: code, error_description: 'SECRET-description' }, { status }),
  };
  google.token.mockImplementation((form) =>
    form.get('grant_type') === 'authorization_code'
      ? google.grant({ refresh_token: `SECRET-refresh-${count + 1}` })
      : google.grant(),
  );
  mswServer.use(
    http.post(GOOGLE_TOKEN_URL, async ({ request }) =>
      google.token(new URLSearchParams(await request.text())),
    ),
    http.post(GOOGLE_REVOKE_URL, async ({ request }) =>
      google.revoke(new URLSearchParams(await request.text())),
    ),
  );
  return google;
}
