import { PillButton } from '../../../components/index.js';
import type { LocationStatus } from '../../../weather/index.js';

const MESSAGES: Partial<Record<LocationStatus, string>> = {
  asking: 'Aguardando a localização. Se o navegador perguntar, escolha permitir.',
  denied: 'A localização está bloqueada. Libere nas configurações do aparelho e tente de novo.',
  unavailable: 'Não foi possível obter a localização agora. Tente de novo.',
};

type Props = {
  location?: LocationStatus | undefined;
  /** Called from the tap, because the browser may ask for the permission. */
  onRetry?: (() => void) | undefined;
};

/** No position of this device. While the browser asks for it there is no button: the dialog has its own. */
export function ClimaLocationPrompt({ location, onRetry }: Props) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <h3 className="text-title-state text-text-primary m-0">De onde você quer ver o clima?</h3>
      <p className="text-body-state text-text-secondary m-0 text-balance">
        O clima acompanha este aparelho, inclusive em viagem.
      </p>
      {onRetry && location !== 'asking' ? (
        <PillButton
          variant="primary"
          loading={location === 'requesting'}
          loadingLabel="obtendo a localização"
          onClick={onRetry}
        >
          Usar a localização deste aparelho
        </PillButton>
      ) : null}
      <p role="status" className="text-caption-state text-text-secondary m-0 empty:hidden">
        {location && MESSAGES[location]}
      </p>
    </div>
  );
}
