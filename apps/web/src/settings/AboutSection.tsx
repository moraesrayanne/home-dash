import { HealthSchema } from '@hd/shared';
import { useEffect, useState } from 'react';
import { apiRequest, UnreachableError } from '../api/index.js';
import { useSession } from '../auth/index.js';
import { InlineAlert } from '../components/index.js';
import { useConnectionNotice } from '../connection/index.js';
import { ConfirmButtons } from './ConfirmButtons.js';
import { OfflineHint } from './OfflineHint.js';
import { SettingsBlock, SettingsSection } from './SettingsSection.js';

/** Plain text and not links: the panel on the wall has no way back from another site. */
const SOURCES = [
  { what: 'Clima', credit: 'Open-Meteo, licença CC BY 4.0', address: 'open-meteo.com' },
  {
    what: 'Nome da cidade',
    credit: '© colaboradores do OpenStreetMap, licença ODbL',
    address: 'openstreetmap.org/copyright',
  },
] as const;

/** Version of our server, which serves this page too. Asked again when the connection is back. */
function useVersion(offline: boolean): string | null | undefined {
  const [version, setVersion] = useState<string | null>();
  useEffect(() => {
    if (offline) return;
    const abort = new AbortController();
    apiRequest('/api/health', HealthSchema, { signal: abort.signal }).then(
      (health) => setVersion(health.version),
      () => {
        if (!abort.signal.aborted) setVersion((known) => known ?? null);
      },
    );
    return () => abort.abort();
  }, [offline]);
  return version ?? (offline ? null : version);
}

function Version({ offline }: { offline: boolean }) {
  const version = useVersion(offline);
  return (
    <SettingsBlock
      title="Versão"
      aside={
        <p role="status" className="text-body-state text-text-secondary m-0">
          {version === undefined
            ? 'Carregando'
            : (version ?? 'O servidor não respondeu, então não dá para ver a versão agora.')}
        </p>
      }
    />
  );
}

function Leave({ offline }: { offline: boolean }) {
  const { logout } = useSession();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const leave = async () => {
    setSending(true);
    setProblem(null);
    try {
      await logout(); // the login takes the place of the whole panel
    } catch (error) {
      setSending(false);
      setProblem(
        error instanceof UnreachableError
          ? 'O servidor não respondeu, e você continua no painel. Tente de novo em instantes.'
          : 'Algo deu errado no servidor, e você continua no painel. Tente de novo em instantes.',
      );
    }
  };

  return (
    <SettingsBlock title="Sair do painel">
      <p className="text-body-state text-text-secondary m-0">
        Só neste aparelho. A conta do Google continua conectada.
      </p>
      {problem ? (
        <InlineAlert tone="warn" title="Não foi possível sair" description={problem} />
      ) : null}
      {offline ? (
        <OfflineHint>Sem conexão com o servidor, não dá para sair agora.</OfflineHint>
      ) : null}
      <ConfirmButtons
        label="Sair"
        question="Sair mesmo? Para voltar, será preciso digitar a senha."
        confirmLabel="Sim, sair"
        sending={sending}
        sendingLabel="saindo"
        disabled={offline}
        onConfirm={() => void leave()}
      />
    </SettingsBlock>
  );
}

export function AboutSection() {
  const offline = useConnectionNotice().notice !== 'none';
  return (
    <SettingsSection title="Sobre">
      <Version offline={offline} />
      <SettingsBlock title="Fontes de dados">
        <dl className="text-body-state text-text-secondary m-0 flex flex-col gap-8">
          {SOURCES.map(({ what, credit, address }) => (
            <div key={what} className="flex flex-wrap gap-x-8">
              <dt className="text-text-primary">{what}</dt>
              <dd className="m-0">
                {credit} ({address})
              </dd>
            </div>
          ))}
        </dl>
      </SettingsBlock>
      <Leave offline={offline} />
    </SettingsSection>
  );
}
