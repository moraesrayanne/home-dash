import { PillButton } from '../../../components/index.js';

/** How the card asks for the location of the device; the grid provides it. */
export type DeviceLocation = {
  status: 'off' | 'requesting' | 'denied' | 'unavailable' | 'on';
  /** Called from the tap, because the browser may ask for the permission. */
  turnOn: () => void;
};

const MESSAGES: Partial<Record<DeviceLocation['status'], string>> = {
  denied: 'A localização está bloqueada. Libere nas configurações do aparelho e tente de novo.',
  unavailable: 'Não foi possível obter a localização agora. Tente de novo.',
  on: 'Localização ligada. Aguardando o clima.',
};

/** No location saved yet. Without `location` there is no button, instead of one that does nothing. */
export function ClimaLocationPrompt({ location }: { location?: DeviceLocation | undefined }) {
  const message = location && MESSAGES[location.status];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <h3 className="text-title-state text-text-primary m-0">De onde você quer ver o clima?</h3>
      <p className="text-body-state text-text-secondary m-0 text-balance">
        O clima acompanha este aparelho, inclusive em viagem.
      </p>
      {location ? (
        <PillButton
          variant="primary"
          loading={location.status === 'requesting'}
          loadingLabel="obtendo a localização"
          onClick={location.turnOn}
        >
          Usar a localização deste aparelho
        </PillButton>
      ) : null}
      <p role="status" className="text-caption-state text-text-secondary m-0 empty:hidden">
        {message}
      </p>
    </div>
  );
}
