import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Chip, Eyebrow, GlassCard, InlineAlert, PillButton, Spinner } from '../components/index.js';
import { usePageTitle } from '../page-title.js';
import { MAX_BATCH, usePhotoUpload, type UploadItem } from './use-photo-upload.js';

/** Address of the page, opened on the phone. */
export const UPLOAD_PATH = '/fotos/enviar';

/**
 * HEIC is left out on purpose: when the page does not accept it, the iPhone hands over a JPEG
 * made from the photo.
 */
const ACCEPT = 'image/jpeg,image/png,image/webp';

const isDone = ({ status }: UploadItem) => status !== 'waiting' && status !== 'sending';

function Status({ status }: Pick<UploadItem, 'status'>) {
  switch (status) {
    case 'waiting':
      return <Chip>Na fila</Chip>;
    case 'sending':
      return (
        <span className="text-chip text-text-chip inline-flex items-center gap-8">
          <Spinner size={16} />
          Enviando
        </span>
      );
    case 'saved':
      return (
        <Chip tone="success" icon="check">
          Salva no painel
        </Chip>
      );
    case 'duplicate':
      return <Chip icon="info">Já estava no painel</Chip>;
    case 'failed':
      return (
        <Chip tone="danger" icon="alert">
          Não enviada
        </Chip>
      );
  }
}

function Preview({ src }: { src: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="rounded-tile bg-ink-a50 size-56 shrink-0 overflow-hidden">
      {broken ? null : (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
          className="size-full object-cover"
        />
      )}
    </span>
  );
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function summaryOf(items: UploadItem[]): string {
  const finished = items.filter(isDone).length;
  if (finished < items.length) return `${finished} de ${items.length} concluídas`;
  const count = (status: UploadItem['status']) => items.filter((i) => i.status === status).length;
  const parts = [
    count('saved') > 0 && plural(count('saved'), 'foto salva', 'fotos salvas'),
    count('duplicate') > 0 && plural(count('duplicate'), 'já estava', 'já estavam') + ' no painel',
    count('failed') > 0 && plural(count('failed'), 'não enviada', 'não enviadas'),
  ];
  return parts.filter(Boolean).join(', ');
}

/**
 * Sends photos from the phone to the panel (RF-81). The design has no screen for it: this one
 * only uses the existing components and tokens, in one column, for a screen of about 390 px.
 */
export function UploadScreen() {
  usePageTitle('Enviar fotos');
  const { items, add, retry } = usePhotoUpload();
  const [tooMany, setTooMany] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const finished = items.filter(isDone).length;
  const sending = finished < items.length;
  const canRetry = !sending && items.some((item) => item.retryable);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // Lets the same file be chosen again.
    event.target.value = '';
    if (files.length === 0) return;
    setTooMany(files.length > MAX_BATCH);
    add(files);
  };

  return (
    <main className="h-full overflow-y-auto px-16 py-28">
      <div className="mx-auto flex max-w-420 flex-col gap-18">
        <GlassCard as="section" aria-labelledby="upload-title">
          <Eyebrow>Central Inteligente</Eyebrow>
          <h1 id="upload-title" className="text-title-card m-0 mt-6">
            Enviar fotos
          </h1>
          <p className="text-body-state text-text-secondary m-0 mt-8">
            Escolha até {MAX_BATCH} fotos por vez, em JPEG, PNG ou WebP. As fotos do iPhone são
            convertidas sozinhas. A localização é apagada antes de guardar.
          </p>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            data-testid="photo-input"
            onChange={choose}
          />
          <PillButton
            variant="primary"
            icon="plus"
            onClick={() => input.current?.click()}
            className="mt-20 min-h-(--touch-target) w-full justify-center"
          >
            {items.length === 0 ? 'Escolher fotos' : 'Escolher mais fotos'}
          </PillButton>
          {tooMany ? (
            <InlineAlert
              className="mt-12"
              tone="warn"
              title={`Só as ${MAX_BATCH} primeiras entraram`}
              description="Quando terminar, escolha as que faltaram."
            />
          ) : null}
        </GlassCard>

        {/* Always mounted: a live region created together with its text is often not read. */}
        <p role="status" className="text-body-strong m-0">
          {items.length > 0 ? summaryOf(items) : null}
        </p>

        {items.length > 0 ? (
          <>
            <div
              role="progressbar"
              aria-label="Fotos concluídas"
              aria-valuemin={0}
              aria-valuemax={items.length}
              aria-valuenow={finished}
              className="rounded-pill bg-white-a12 h-8 overflow-hidden"
            >
              <div
                className="bg-accent rounded-pill h-full transition-[width]"
                style={{ width: `${(finished / items.length) * 100}%` }}
              />
            </div>
            {canRetry ? (
              <PillButton
                icon="refresh"
                onClick={retry}
                className="min-h-(--touch-target) w-full justify-center"
              >
                Tentar de novo
              </PillButton>
            ) : null}
            <ul aria-label="Fotos escolhidas" className="m-0 flex list-none flex-col gap-10 p-0">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="rounded-tile border-white-a12 bg-white-a05 flex items-start gap-12 border p-12"
                >
                  <Preview src={item.preview} />
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-6">
                    <span className="text-body-strong w-full truncate">{item.name}</span>
                    <Status status={item.status} />
                    {item.problem ? (
                      <span className="text-caption-state text-danger-text-soft">
                        {item.problem}
                      </span>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </div>
    </main>
  );
}
