import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  renameSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import type { Photo } from '@hd/shared';
import { eq } from 'drizzle-orm';
import { schema, type Db } from '../../platform/db/index.js';
import type { ProcessedPhoto } from './image.js';

const { photos } = schema;

function writeDurably(path: string, data: Buffer): void {
  const fd = openSync(path, 'wx');
  try {
    let written = 0;
    while (written < data.length) written += writeSync(fd, data, written);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/**
 * Photos on disk plus their rows:
 *
 *     <root>/<id>.jpg             the picture (`photos.filename`)
 *     <root>/thumbs/<id>.jpg      its thumbnail, same name
 *     <root>/.incoming/<id>/      a save in progress
 *
 * Files and row stay together: both files are written in `.incoming/<id>`, moved to their place
 * and only then the row is inserted. Any error undoes the move. After a crash, the folder left in
 * `.incoming` tells which save to undo, so files that merely have no row (an older database
 * restored from a backup) are never touched.
 */
export class PhotoStore {
  private readonly thumbs: string;
  private readonly incoming: string;

  constructor(
    private readonly db: Db,
    private readonly root: string,
  ) {
    this.thumbs = join(root, 'thumbs');
    this.incoming = join(root, '.incoming');
    mkdirSync(this.thumbs, { recursive: true });
    mkdirSync(this.incoming, { recursive: true });
    this.undoInterrupted();
  }

  findByHash(contentHash: string): Photo | undefined {
    const row = this.db.select().from(photos).where(eq(photos.contentHash, contentHash)).get();
    // Every row with a hash was written by `save`, which always sets the size.
    return row && { id: row.id, width: row.width!, height: row.height!, addedAt: row.addedAt };
  }

  /** Synchronous on purpose: nothing else runs between moving the files and inserting the row. */
  save(id: string, contentHash: string, addedAt: number, processed: ProcessedPhoto): Photo {
    const staging = join(this.incoming, id);
    const filename = `${id}.jpg`;
    const photo: Photo = { id, width: processed.width, height: processed.height, addedAt };
    try {
      mkdirSync(staging);
      writeDurably(join(staging, 'photo.jpg'), processed.image);
      writeDurably(join(staging, 'thumb.jpg'), processed.thumbnail);
      renameSync(join(staging, 'photo.jpg'), join(this.root, filename));
      renameSync(join(staging, 'thumb.jpg'), join(this.thumbs, filename));
      this.db
        .insert(photos)
        .values({ ...photo, filename, contentHash })
        .run();
    } catch (err) {
      this.undo(id);
      throw err;
    }
    try {
      rmSync(staging, { recursive: true, force: true });
    } catch {
      // The photo is saved. The next start finds its row and only removes this empty folder.
    }
    return photo;
  }

  private undo(id: string): void {
    const filename = `${id}.jpg`;
    rmSync(join(this.root, filename), { force: true });
    rmSync(join(this.thumbs, filename), { force: true });
    // Last: while it exists, the next start tries again.
    rmSync(join(this.incoming, id), { recursive: true, force: true });
  }

  private undoInterrupted(): void {
    for (const id of readdirSync(this.incoming)) {
      // The row is the last step: if it exists, the save was complete.
      const saved = this.db.select().from(photos).where(eq(photos.id, id)).get();
      if (saved) rmSync(join(this.incoming, id), { recursive: true, force: true });
      else this.undo(id);
    }
  }
}
