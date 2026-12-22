import { AppError } from '../../app/errors.js';
import type { WsGuard } from '../../platform/ws-hub/index.js';
import type { AgentTokenService } from './agent-token-service.js';
import { sessionTokenOf } from './guard.js';
import { NetworkMatcher } from './networks.js';
import type { SessionService } from './session-service.js';

export interface WsAuthOptions {
  sessions: SessionService;
  agentTokens: AgentTokenService;
  /** CIDR ranges the agent may connect from (Tailscale by default, see config). */
  agentNetworks: readonly string[];
}

const BEARER = /^Bearer ([^\s]+)$/;

/**
 * Gates for the WebSocket upgrade (E3-03). They answer with an HTTP error before the socket
 * is upgraded: 401 without credentials, 403 for a foreign origin or network. A browser cannot
 * read that status, so it only sees the connection fail; non-browser clients see the code.
 * Neither the cookie nor the token is ever logged.
 */
export function createWsGuards({ sessions, agentTokens, agentNetworks }: WsAuthOptions): {
  tablet: WsGuard;
  agent: WsGuard;
} {
  const networks = new NetworkMatcher(agentNetworks);

  const tablet: WsGuard = (request) => {
    // Browsers always send Origin on a WebSocket. It must be this same site, so a page on
    // another site cannot ride on the cookie (cross-site WebSocket hijacking).
    const origin = request.headers.origin;
    if (origin !== undefined) {
      let originHost: string | undefined;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = undefined;
      }
      if (originHost === undefined || originHost !== request.host) {
        request.log.warn('ws refused: origin does not match');
        throw new AppError('FORBIDDEN', 'Origem não permitida.');
      }
    }
    if (!sessions.validate(sessionTokenOf(request))) {
      request.log.warn({ ip: request.ip }, 'ws refused: no valid session');
      throw new AppError('UNAUTHORIZED');
    }
  };

  const agent: WsGuard = (request) => {
    if (!networks.contains(request.ip)) {
      request.log.warn({ ip: request.ip }, 'ws agent refused: network not allowed');
      throw new AppError('FORBIDDEN', 'Rede não permitida.');
    }
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    if (!agentTokens.verify(token)) {
      request.log.warn({ ip: request.ip }, 'ws agent refused: missing or wrong token');
      throw new AppError('UNAUTHORIZED');
    }
  };

  return { tablet, agent };
}
