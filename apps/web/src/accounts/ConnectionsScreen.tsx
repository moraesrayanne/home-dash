import {
  CONNECTIONS_PATH,
  GOOGLE_START_PATH,
  GoogleConnectErrorSchema,
  GoogleDisconnectResponseSchema,
  GooglePermissionSchema,
  type GoogleConnectError,
  type GooglePermission,
  type GoogleStatus,
} from '@hd/shared';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useEffect, useState, type ReactNode } from 'react';
import { apiRequest, UnreachableError } from '../api/index.js';
import { Chip, GlassCard, InlineAlert, PillButton, Spinner } from '../components/index.js';
import { useConnectionStatus } from '../ws/index.js';
import { useGoogleStatus } from './use-google-status.js';

export type ConnectionsSearch = { google?: GoogleConnectError; missing?: string };

/** Only known codes are read from the address; anything else is as if it were not there. */
export function parseConnectionsSearch(search: Record<string, unknown>): ConnectionsSearch {
  const google = GoogleConnectErrorSchema.safeParse(search['google']).data;
  if (!google) return {};
  const missing = search['missing'];
  return { google, ...(typeof missing === 'string' ? { missing } : {}) };
}

type Problem = { title: string; description: string };

const PERMISSION_NAMES: Record<GooglePermission, string> = {
  calendar_events: 'ver os eventos das agendas',
  calendar_list: 'ver a lista de agendas',
  tasks: 'ver e editar as tarefas',
};

function missingText(missing = ''): string {
  const names = missing.split('.').flatMap((id) => {
    const permission = GooglePermissionSchema.safeParse(id).data;
    return permission ? [PERMISSION_NAMES[permission]] : [];
  });
  const list = new Intl.ListFormat('pt-BR').format(names);
  return `${list ? `Faltou permitir: ${list}. ` : ''}Conecte de novo e marque todas as caixas na tela do Google.`;
}

const PROBLEMS: Record<Exclude<GoogleConnectError, 'missing_permissions'>, Problem> = {
  denied: {
    title: 'O acesso não foi permitido',
    description: 'Você cancelou na tela do Google. Nada mudou no painel.',
  },
  invalid_return: {
    title: 'Esta tentativa não vale mais',
    description:
      'Ela passou de 10 minutos, já foi usada ou voltou em outro navegador. Conecte de novo.',
  },
  wrong_address: {
    title: 'O painel foi aberto por outro endereço',
    description:
      'Para conectar, abra o painel pelo endereço configurado no servidor (HD_PUBLIC_URL).',
  },
  bad_credentials: {
    title: 'O Google não reconheceu o servidor',
    description: 'Confira HD_GOOGLE_CLIENT_ID e HD_GOOGLE_CLIENT_SECRET e reinicie o servidor.',
  },
  failed: {
    title: 'Não foi possível conectar',
    description: 'O Google não concluiu a conexão. Tente de novo em instantes.',
  },
};

const problemOf = ({ google, missing }: ConnectionsSearch): Problem | null => {
  if (!google) return null;
  if (google === 'missing_permissions') {
    return { title: 'Faltaram permissões', description: missingText(missing) };
  }
  return PROBLEMS[google];
};

const NOT_REVOKED: Problem = {
  title: 'Desconectado só no painel',
  description:
    'O Google não confirmou a remoção. Para terminar, remova o acesso do painel em myaccount.google.com/connections.',
};

const STATUS: Record<GoogleStatus, { chip: ReactNode; text: string }> = {
  not_configured: {
    chip: <Chip icon="info">Não configurado</Chip>,
    text: 'O servidor ainda não tem as credenciais do Google. Preencha HD_GOOGLE_CLIENT_ID e HD_GOOGLE_CLIENT_SECRET e reinicie o servidor.',
  },
  disconnected: {
    chip: <Chip icon="info">Desconectado</Chip>,
    text: 'Conecte a sua conta para o painel mostrar a agenda e as tarefas. Na tela do Google, marque todas as permissões.',
  },
  connected: {
    chip: (
      <Chip tone="success" icon="check">
        Conectado
      </Chip>
    ),
    text: 'O painel pode ler a sua agenda e ver e editar as suas tarefas.',
  },
  needs_reauth: {
    chip: (
      <Chip tone="warn" icon="alert">
        Precisa reconectar
      </Chip>
    ),
    text: 'O Google encerrou o acesso do painel. Conecte a conta de novo para voltar a atualizar a agenda e as tarefas.',
  },
};

/** A form and not a link: it looks like the other buttons and opens Google as a page. */
function ConnectButton({ again }: { again: boolean }) {
  return (
    <form method="get" action={GOOGLE_START_PATH}>
      <PillButton type="submit" variant="primary">
        {again ? 'Reconectar conta' : 'Conectar conta'}
      </PillButton>
    </form>
  );
}

/**
 * Asks before disconnecting. "Cancelar" takes the place of "Desconectar" (it is the same button),
 * so a double tap cancels instead of confirming, and the keyboard focus is not lost.
 */
function DisconnectButtons({ sending, onConfirm }: { sending: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-col gap-20">
      <p role="status" className="text-body-strong m-0 empty:hidden">
        {asking ? 'Desconectar mesmo? A agenda e as tarefas deixam de atualizar.' : null}
      </p>
      <div className="flex flex-wrap gap-20">
        <PillButton disabled={sending} onClick={() => setAsking(!asking)}>
          {asking ? 'Cancelar' : 'Desconectar'}
        </PillButton>
        {asking ? (
          <PillButton loading={sending} loadingLabel="desconectando" onClick={onConfirm}>
            Sim, desconectar
          </PillButton>
        ) : null}
      </div>
    </div>
  );
}

function GoogleAccount() {
  const status = useGoogleStatus();
  const offline = useConnectionStatus() === 'offline';
  const search = useSearch({ from: CONNECTIONS_PATH });
  const navigate = useNavigate();
  const [problem, setProblem] = useState(() => problemOf(search));
  const [sending, setSending] = useState(false);

  // The result is shown once: reloading the page later must not bring it back.
  useEffect(() => {
    if (search.google) void navigate({ to: CONNECTIONS_PATH, search: {}, replace: true });
  }, [search.google, navigate]);

  const disconnect = async () => {
    setSending(true);
    setProblem(null);
    try {
      const { revoked } = await apiRequest(
        '/api/connect/google/disconnect',
        GoogleDisconnectResponseSchema,
        { method: 'POST' },
      );
      if (!revoked) setProblem(NOT_REVOKED);
    } catch (error) {
      setProblem({
        title: 'Não foi possível desconectar',
        description:
          error instanceof UnreachableError
            ? 'O servidor não respondeu. Tente de novo em instantes.'
            : 'Algo deu errado no servidor. Tente de novo em instantes.',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <GlassCard as="section" aria-labelledby="google-title" className="gap-14">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <h3 id="google-title" className="text-title-state m-0">
          Google
        </h3>
        <div role="status">
          {status ? (
            STATUS[status].chip
          ) : offline ? (
            <Chip tone="danger" icon="wifi-off">
              Sem resposta do servidor
            </Chip>
          ) : (
            <span className="text-chip text-text-chip inline-flex items-center gap-8">
              <Spinner size={16} />
              Carregando
            </span>
          )}
        </div>
      </div>
      {problem ? (
        <InlineAlert tone="warn" title={problem.title} description={problem.description} />
      ) : null}
      {status ? (
        <p className="text-body-state text-text-secondary m-0">{STATUS[status].text}</p>
      ) : null}
      {status === 'disconnected' || status === 'needs_reauth' ? (
        <>
          <p className="text-body-state text-text-secondary m-0">
            Prefira o computador: o Google pode recusar o login no navegador do tablet. Basta
            conectar uma vez, e vale para todos os aparelhos.
          </p>
          <ConnectButton again={status === 'needs_reauth'} />
        </>
      ) : null}
      {status === 'connected' ? (
        <DisconnectButtons sending={sending} onConfirm={() => void disconnect()} />
      ) : null}
    </GlassCard>
  );
}

/**
 * Accounts the panel uses (E6-02). The design has no screen for it: this one only uses the
 * existing components and tokens. The greeting in the header is the h1 of the page.
 */
export function ConnectionsScreen() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-640 flex-col gap-18 p-4">
        <h2 className="text-title-card m-0">Conexões</h2>
        <GoogleAccount />
      </div>
    </div>
  );
}
