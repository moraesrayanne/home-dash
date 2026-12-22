import { MAX_PHOTO_BYTES, PHOTO_FIELD, PhotoUploadResponseSchema } from '@hd/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, HttpError } from '../api/index.js';
import { convertHeic } from './heic.js';

/** Photos taken from one choice of files. */
export const MAX_BATCH = 30;

/** The largest file (25 MB) at a little over 1 Mbps, plus the processing on the server. */
export const UPLOAD_TIMEOUT_MS = 4 * 60_000;

export type UploadStatus = 'waiting' | 'sending' | 'saved' | 'duplicate' | 'failed';

export interface UploadItem {
  id: number;
  name: string;
  /** Object URL of the file, for the small preview. */
  preview: string;
  status: UploadStatus;
  /** Why it failed, in pt-BR. */
  problem?: string;
  /** The same file may work later (no connection, limit); a broken file never will. */
  retryable?: boolean;
}

type Outcome = Pick<UploadItem, 'status' | 'problem' | 'retryable'>;

async function send(file: Blob, signal: AbortSignal): Promise<Outcome> {
  try {
    const photo = await convertHeic(file);
    if (photo.size > MAX_PHOTO_BYTES) {
      const max = MAX_PHOTO_BYTES / 1024 / 1024;
      return { status: 'failed', problem: `Esta foto é grande demais. O máximo é ${max} MB.` };
    }
    const body = new FormData();
    // Generic name: the real one may say something personal, and the server ignores it.
    body.append(PHOTO_FIELD, photo, 'photo');
    const { duplicate } = await apiRequest('/api/photos', PhotoUploadResponseSchema, {
      method: 'POST',
      body,
      signal,
      timeoutMs: UPLOAD_TIMEOUT_MS,
    });
    return { status: duplicate ? 'duplicate' : 'saved' };
  } catch (error) {
    if (error instanceof HttpError) {
      const retryable = error.status === 429 || error.status >= 500;
      return { status: 'failed', problem: error.message, retryable };
    }
    return {
      status: 'failed',
      problem: 'Sem conexão com o servidor. Confira a internet e tente de novo.',
      retryable: true,
    };
  }
}

/** The list of photos being sent, one at a time, in the order they were chosen. */
export function usePhotoUpload() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const files = useRef(new Map<number, File>());
  const previews = useRef<string[]>([]);
  const queue = useRef<number[]>([]);
  const running = useRef<AbortController | null>(null);
  const nextId = useRef(1);

  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
      queue.current = [];
      previews.current.forEach((url) => URL.revokeObjectURL(url));
      previews.current = [];
    },
    [],
  );

  const run = useCallback(async () => {
    if (running.current) return;
    const abort = new AbortController();
    running.current = abort;
    const update = (id: number, change: Outcome) =>
      setItems((now) => now.map((item) => (item.id === id ? { ...item, ...change } : item)));

    for (let id = queue.current.shift(); id !== undefined; id = queue.current.shift()) {
      update(id, { status: 'sending' });
      const outcome = await send(files.current.get(id)!, abort.signal);
      if (abort.signal.aborted) return;
      // The file is only kept while it may be sent again.
      if (!outcome.retryable) files.current.delete(id);
      update(id, outcome);
    }
    running.current = null;
  }, []);

  const add = useCallback(
    (chosen: File[]) => {
      const added = chosen.slice(0, MAX_BATCH).map((file): UploadItem => {
        const id = nextId.current++;
        const preview = URL.createObjectURL(file);
        files.current.set(id, file);
        previews.current.push(preview);
        queue.current.push(id);
        return { id, name: file.name, preview, status: 'waiting' };
      });
      setItems((now) => [...now, ...added]);
      void run();
    },
    [run],
  );

  const retry = useCallback(() => {
    const again = items.filter((item) => item.retryable).map((item) => item.id);
    queue.current.push(...again);
    setItems((now) =>
      now.map((item) =>
        again.includes(item.id)
          ? { id: item.id, name: item.name, preview: item.preview, status: 'waiting' }
          : item,
      ),
    );
    void run();
  }, [items, run]);

  return { items, add, retry };
}
