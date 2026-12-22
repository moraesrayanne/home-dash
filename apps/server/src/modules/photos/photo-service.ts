import { createHash, randomUUID } from 'node:crypto';
import type { PhotoUploadResponse } from '@hd/shared';
import { processPhoto } from './image.js';
import type { PhotoStore } from './photo-store.js';

/** Uploads accepted per window, whatever their result. The page sends up to 30 at a time. */
export const MAX_UPLOADS = 120;
export const UPLOAD_WINDOW_MS = 10 * 60_000;
/** Uploads being received or processed at once. Each one may hold a whole file in memory. */
export const MAX_IN_FLIGHT = 2;
const BUSY_RETRY_MS = 5000;

export type UploadGate =
  { allowed: true; release: () => void } | { allowed: false; retryAfterMs: number };

/** Upload rules: how many at once, how often, one processed at a time, and no duplicates. */
export class PhotoService {
  private inFlight = 0;
  private started: number[] = [];
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: PhotoStore,
    private readonly now: () => number = Date.now,
  ) {}

  /** Call before reading the body. In memory: a restart clears the count. */
  begin(): UploadGate {
    const now = this.now();
    this.started = this.started.filter((at) => now - at < UPLOAD_WINDOW_MS);
    const oldest = this.started[0];
    if (oldest !== undefined && this.started.length >= MAX_UPLOADS) {
      return { allowed: false, retryAfterMs: oldest + UPLOAD_WINDOW_MS - now };
    }
    if (this.inFlight >= MAX_IN_FLIGHT) return { allowed: false, retryAfterMs: BUSY_RETRY_MS };
    this.started.push(now);
    this.inFlight += 1;
    return { allowed: true, release: () => (this.inFlight -= 1) };
  }

  /** Processes and keeps the photo, after the ones that arrived before it. */
  add(file: Buffer): Promise<PhotoUploadResponse> {
    const result = this.queue.then(() => this.process(file));
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async process(file: Buffer): Promise<PhotoUploadResponse> {
    const hash = createHash('sha256').update(file).digest('hex');
    const existing = this.store.findByHash(hash);
    if (existing) return { photo: existing, duplicate: true };
    const processed = await processPhoto(file);
    return { photo: this.store.save(randomUUID(), hash, this.now(), processed), duplicate: false };
  }
}
