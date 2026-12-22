import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { apiError, MAX_PHOTO_BYTES, PHOTO_FIELD, type PhotoUploadResponse } from '@hd/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';
import { createAppRouter, createTestHistory } from '../router.js';
import { expectNoA11yViolations } from '../test/axe.js';
import { server } from '../test/server.js';
import { UPLOAD_PATH } from './index.js';
import { MAX_BATCH } from './use-photo-upload.js';

const answer = (duplicate = false): PhotoUploadResponse => ({
  photo: { id: '3f0f8a52-3c55-4c0e-9d2e-0d6c1c1a7b11', width: 1920, height: 1440, addedAt: 1 },
  duplicate,
});
const jpeg = (name: string) => new File([new Uint8Array([0xff, 0xd8, 0xff])], name);
const heic = () => new File(['\0\0\0\u0018ftypheic', '\0'.repeat(50)], 'IMG_1.HEIC');

/** What the fake server answers to each photo, in order; the last one repeats. */
let answers: Array<() => Response | Promise<Response>>;
let received: Blob[];

beforeEach(async () => {
  // This Vitest cannot send a jsdom Blob through fetch; the classes of Node behave like the browser.
  const form = await new Response(new URLSearchParams()).formData();
  vi.stubGlobal('FormData', form.constructor);
  vi.stubGlobal('File', NodeFile);
  vi.stubGlobal('Blob', NodeBlob);
  answers = [() => HttpResponse.json(answer(), { status: 201 })];
  received = [];
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  server.use(
    http.post('/api/photos', async ({ request }) => {
      received.push((await request.formData()).get(PHOTO_FIELD) as File);
      return (answers.length > 1 ? answers.shift()! : answers[0]!)();
    }),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open() {
  const view = render(<App router={createAppRouter(createTestHistory(UPLOAD_PATH))} />);
  await screen.findByRole('heading', { level: 1, name: 'Enviar fotos' });
  return view;
}
const choose = (...files: File[]) =>
  fireEvent.change(screen.getByTestId('photo-input'), { target: { files } });
const card = async (name: string) => (await screen.findByText(name)).closest('li')!;

describe('photo upload page', () => {
  it('stands alone: no header and no tab bar, unlike the Fotos tab', async () => {
    const { container } = await open();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(document.title).toMatch(/^Enviar fotos/);
    await expectNoA11yViolations(container);
  });

  it('opens the photo picker, which does not list HEIC so that the iPhone converts it', async () => {
    await open();
    const input = screen.getByTestId<HTMLInputElement>('photo-input');
    const click = vi.spyOn(input, 'click');
    fireEvent.click(screen.getByRole('button', { name: 'Escolher fotos' }));
    expect(click).toHaveBeenCalledOnce();
    expect(input.multiple).toBe(true);
    expect(input.accept).toBe('image/jpeg,image/png,image/webp');
  });

  it('sends one photo at a time and shows the progress of each', async () => {
    let finish!: (response: Response) => void;
    answers = [
      () => new Promise<Response>((resolve) => (finish = resolve)),
      () => HttpResponse.json(answer(true)),
    ];
    const { container } = await open();
    choose(jpeg('a.jpg'), jpeg('b.jpg'));
    expect(await within(await card('a.jpg')).findByText('Enviando')).toBeInTheDocument();
    expect(within(await card('b.jpg')).getByText('Na fila')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 de 2 concluídas');
    expect(screen.getByRole('progressbar', { name: 'Fotos concluídas' })).toHaveAttribute(
      'aria-valuemax',
      '2',
    );
    await vi.waitFor(() => expect(received).toHaveLength(1));
    await expectNoA11yViolations(container);

    await act(async () => finish(HttpResponse.json(answer(), { status: 201 })));
    expect(await within(await card('a.jpg')).findByText('Salva no painel')).toBeInTheDocument();
    expect(await within(await card('b.jpg')).findByText('Já estava no painel')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 foto salva, 1 já estava no painel');
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });

  it('shows the reason of a refused photo and goes on with the others', async () => {
    const reason = 'Não foi possível abrir esta foto.';
    answers = [
      () => HttpResponse.json(apiError('BAD_REQUEST', undefined, reason), { status: 400 }),
      () => HttpResponse.json(answer(), { status: 201 }),
    ];
    const { container } = await open();
    choose(jpeg('ruim.jpg'), jpeg('boa.jpg'));
    expect(await within(await card('ruim.jpg')).findByText(reason)).toBeInTheDocument();
    expect(await within(await card('boa.jpg')).findByText('Salva no painel')).toBeInTheDocument();
    // Trying again would not fix a broken file.
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
    await expectNoA11yViolations(container);
  });

  it('sends again only what failed for lack of connection', async () => {
    answers = [
      () => HttpResponse.json(answer(), { status: 201 }),
      () => HttpResponse.error(),
      () => HttpResponse.json(answer(), { status: 201 }),
    ];
    await open();
    choose(jpeg('a.jpg'), jpeg('b.jpg'));
    expect(await within(await card('b.jpg')).findByText(/Sem conexão/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await within(await card('b.jpg')).findByText('Salva no painel')).toBeInTheDocument();
    expect(received).toHaveLength(3);
    expect(screen.getByRole('status')).toHaveTextContent('2 fotos salvas');
  });

  it('does not send a photo over the size limit', async () => {
    await open();
    const big = jpeg('grande.jpg');
    Object.defineProperty(big, 'size', { value: MAX_PHOTO_BYTES + 1 });
    choose(big);
    expect(await within(await card('grande.jpg')).findByText(/25 MB/)).toBeInTheDocument();
    expect(received).toHaveLength(0);
  });

  it(
    'takes only the first photos of a choice that is too large, and says so',
    { timeout: 15_000 },
    async () => {
      await open();
      choose(...Array.from({ length: MAX_BATCH + 1 }, (_, i) => jpeg(`${i}.jpg`)));
      expect(await screen.findByText('Só as 30 primeiras entraram')).toBeInTheDocument();
      expect(screen.getAllByRole('listitem')).toHaveLength(MAX_BATCH);
      // 30 requests in a row: slow on a busy machine.
      expect(
        await screen.findByText('30 fotos salvas', {}, { timeout: 10_000 }),
      ).toBeInTheDocument();
    },
  );
});

describe('HEIC', () => {
  it('is converted to JPEG by a browser that can open it, reduced to 1920 px', async () => {
    class SafariImage {
      src = '';
      naturalWidth = 4032;
      naturalHeight = 3024;
      decode = () => Promise.resolve();
    }
    vi.stubGlobal('Image', SafariImage);
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
      done(new Blob(['converted'])),
    );
    await open();
    choose(heic());
    expect(await screen.findByText('Salva no painel')).toBeInTheDocument();
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1920, 1440);
    expect(received[0]!.size).toBe('converted'.length);
  });

  it('goes as it is when the browser cannot open it, and the answer of the server is shown', async () => {
    class ChromeImage {
      src = '';
      decode = () => Promise.reject(new Error('unsupported'));
    }
    vi.stubGlobal('Image', ChromeImage);
    const reason = 'Esta foto está em HEIC.';
    answers = [
      () =>
        HttpResponse.json(apiError('UNSUPPORTED_MEDIA_TYPE', undefined, reason), { status: 415 }),
    ];
    await open();
    const file = heic();
    choose(file);
    expect(await screen.findByText(reason)).toBeInTheDocument();
    expect(received[0]!.size).toBe(file.size);
  });
});
