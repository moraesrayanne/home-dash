import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ApiErrorSchema,
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  MAX_PHOTO_BYTES,
  PHOTO_FIELD,
  PhotoUploadResponseSchema,
  SESSION_COOKIE,
} from '@hd/shared';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app/index.js';
import { openAndMigrate, schema, type DbHandle } from '../../platform/db/index.js';
import { createAuth, SessionService, SqliteSessionStore } from '../auth/index.js';
import { AccountService, Argon2Hasher, SqliteAccountStore } from '../auth/index.js';
import { MAX_IN_FLIGHT, MAX_UPLOADS, PhotoService, UPLOAD_WINDOW_MS } from './photo-service.js';
import { photosModule, PhotoStore } from './index.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const csrf = { [CSRF_HEADER]: CSRF_HEADER_VALUE };

let handle: DbHandle;
let app: FastifyInstance;
let service: PhotoService;
let root: string;
let cookie: string;
let clock: number;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'hd-photos-'));
  clock = 1_800_000_000_000;
  handle = openAndMigrate(':memory:', MIGRATIONS);
  const sessions = new SessionService(new SqliteSessionStore(handle.db), { idleDays: 30 });
  const auth = createAuth({
    accounts: new AccountService(
      new SqliteAccountStore(handle.db),
      new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
    ),
    sessions,
  });
  cookie = `${SESSION_COOKIE}=${sessions.create('Celular').token}`;
  service = new PhotoService(new PhotoStore(handle.db, root), () => clock);
  app = await buildApp({
    version: '0.0.0-test',
    modules: [auth.module, photosModule(service, auth.requireSession)],
  });
});

afterEach(async () => {
  await app.close();
  handle.close();
  rmSync(root, { recursive: true, force: true });
});

async function multipartOf(...files: Array<{ data: Buffer; name?: string; type?: string }>) {
  const form = new FormData();
  for (const { data, name = 'foto.jpg', type = 'image/jpeg' } of files) {
    form.append(PHOTO_FIELD, new Blob([new Uint8Array(data)], { type }), name);
  }
  const encoded = new Response(form);
  return {
    payload: Buffer.from(await encoded.arrayBuffer()),
    headers: { 'content-type': encoded.headers.get('content-type')! },
  };
}

async function upload(data: Buffer, name?: string, extra: Record<string, string> = {}) {
  const { payload, headers } = await multipartOf({ data, ...(name ? { name } : {}) });
  return app.inject({
    method: 'POST',
    url: '/api/photos',
    payload,
    headers: { ...csrf, cookie, ...headers, ...extra },
  });
}

const rows = () => handle.db.select().from(schema.photos).all();
/** Every file under the photo folder, wherever it is. */
const filesOnDisk = () =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name);
const expectNothingKept = () => {
  expect(rows()).toEqual([]);
  expect(filesOnDisk()).toEqual([]);
  expect(readdirSync(join(root, '.incoming'))).toEqual([]);
};
const errorOf = (response: { json: () => unknown }) => ApiErrorSchema.parse(response.json()).error;

/** Red on the left, blue on the right. */
const picture = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: '#ff0000' } }).composite([
    {
      input: {
        create: { width: width / 2, height, channels: 3, background: '#0000ff' },
      },
      left: width / 2,
      top: 0,
    },
  ]);
const smallJpeg = () => picture(64, 48).jpeg().toBuffer();

/** 12 MP, lying on its side (orientation 6), with camera, GPS and XMP metadata. */
const phonePhoto = () =>
  picture(4000, 3000)
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD0: { Make: 'SyntheticCam' },
      IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '1/1 2/1 3/1' },
    })
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"/></x:xmpmeta>',
    )
    .jpeg()
    .toBuffer();

// Draws and processes a real 12 MP picture: slow on a busy machine, so it gets more than 5 s.
describe('a 12 MP phone photo', { timeout: 30_000 }, () => {
  it('is kept upright at 1920 px, with a thumbnail and no metadata at all', async () => {
    const original = await phonePhoto();
    const before = await sharp(original).metadata();
    expect(before).toMatchObject({ width: 4000, height: 3000, orientation: 6 });
    expect(before.exif?.includes('SyntheticCam')).toBe(true);
    // 0x8825 is the tag that points to the GPS block (either byte order).
    const hasGps = (exif?: Buffer) =>
      !!exif &&
      (exif.includes(Buffer.from([0x88, 0x25])) || exif.includes(Buffer.from([0x25, 0x88])));
    expect(hasGps(before.exif)).toBe(true);
    expect(before.xmp).toBeDefined();

    const response = await upload(original);
    expect(response.statusCode).toBe(201);
    const { photo, duplicate } = PhotoUploadResponseSchema.parse(response.json());
    expect(duplicate).toBe(false);
    expect(photo).toMatchObject({ width: 1440, height: 1920, addedAt: clock });

    const image = readFileSync(join(root, `${photo.id}.jpg`));
    const thumb = readFileSync(join(root, 'thumbs', `${photo.id}.jpg`));
    expect(await sharp(image).metadata()).toMatchObject({ width: 1440, height: 1920 });
    expect(await sharp(thumb).metadata()).toMatchObject({ width: 360, height: 480 });

    for (const file of [image, thumb]) {
      const meta = await sharp(file).metadata();
      expect(meta.format).toBe('jpeg');
      for (const key of ['exif', 'xmp', 'iptc', 'icc', 'orientation'] as const) {
        expect(meta[key], key).toBeUndefined();
      }
      // And in the bytes themselves, whatever the parser thinks.
      for (const text of ['Exif', 'SyntheticCam', 'xmpmeta', 'ns.adobe.com']) {
        expect(file.includes(text), text).toBe(false);
      }
      // Turned 90 degrees clockwise: what was on the left is now on top.
      const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
      const pixel = (y: number) => [...data.subarray(y * info.width * 3, y * info.width * 3 + 3)];
      expect(pixel(5)[0]).toBeGreaterThan(200);
      expect(pixel(info.height - 5)[2]).toBeGreaterThan(200);
    }

    expect(rows()).toMatchObject([{ id: photo.id, filename: `${photo.id}.jpg`, width: 1440 }]);
    // Only the two new pictures: the original is not kept.
    expect(filesOnDisk()).toHaveLength(2);
  });
});

describe('accepted files', () => {
  it('does not enlarge a small picture', async () => {
    const { photo } = PhotoUploadResponseSchema.parse((await upload(await smallJpeg())).json());
    expect(photo).toMatchObject({ width: 64, height: 48 });
  });

  it.each(['png', 'webp'] as const)('turns a %s with a wrong name into JPEG', async (format) => {
    const response = await upload(await picture(64, 48).toFormat(format).toBuffer(), 'x.txt');
    expect(response.statusCode).toBe(201);
    const { photo } = PhotoUploadResponseSchema.parse(response.json());
    expect((await sharp(join(root, `${photo.id}.jpg`)).metadata()).format).toBe('jpeg');
  });

  it.each(['../../escape.jpg', '..\\..\\escape.jpg', '/etc/escape.jpg'])(
    'never uses the sent name as a path (%s)',
    async (name) => {
      const { photo } = PhotoUploadResponseSchema.parse(
        (await upload(await smallJpeg(), name)).json(),
      );
      expect(filesOnDisk()).toEqual([`${photo.id}.jpg`, `${photo.id}.jpg`]);
      expect(rows()[0]!.filename).toBe(`${photo.id}.jpg`);
    },
  );

  it('does not keep the same photo twice, even when sent at the same moment', async () => {
    const file = await smallJpeg();
    const [a, b] = await Promise.all([upload(file, 'a.jpg'), upload(file, 'b.jpg')]);
    expect([a.statusCode, b.statusCode].sort()).toEqual([200, 201]);
    const again = await upload(file);
    expect(again.statusCode).toBe(200);
    const answers = [a, b, again].map((r) => PhotoUploadResponseSchema.parse(r.json()));
    expect(new Set(answers.map((x) => x.photo.id)).size).toBe(1);
    expect(answers[2]!.duplicate).toBe(true);
    expect(rows()).toHaveLength(1);
    expect(filesOnDisk()).toHaveLength(2);
  });
});

describe('refused files', () => {
  /** The start of an iPhone file: enough to be recognized. There is no HEVC encoder here. */
  const heic = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from('ftypheic\0\0\0\0mif1heic', 'latin1'),
    Buffer.alloc(2000, 7),
  ]);

  it('explains what to do with a HEIC the phone could not convert', async () => {
    const response = await upload(heic, 'foto.heic');
    expect(response.statusCode).toBe(415);
    expect(errorOf(response).message).toMatch(/HEIC.*JPEG/);
    expectNothingKept();
  });

  it.each([
    ['text with a photo name', async () => Buffer.from('not a photo')],
    ['SVG', async () => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['GIF', () => picture(8, 8).gif().toBuffer()],
    ['AVIF', () => picture(16, 16).avif().toBuffer()],
  ])('refuses %s by its content', async (_name, make) => {
    const response = await upload(await make(), 'foto.jpg');
    expect(response.statusCode).toBe(415);
    expect(errorOf(response).message).toMatch(/JPEG, PNG ou WebP/);
    expectNothingKept();
  });

  it('refuses a truncated photo and one with only the first bytes right', async () => {
    const whole = await picture(800, 600).jpeg().toBuffer();
    const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 1)]);
    for (const file of [whole.subarray(0, whole.length / 2), fake]) {
      const response = await upload(file);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).message).toMatch(/corrompido/);
    }
    expectNothingKept();
  });

  it('refuses a file over the byte limit', async () => {
    const big = Buffer.concat([await smallJpeg(), Buffer.alloc(MAX_PHOTO_BYTES)]);
    const response = await upload(big);
    expect(response.statusCode).toBe(413);
    expect(errorOf(response).message).toMatch(/25 MB/);
    expectNothingKept();
  });

  it('refuses a small file that expands to too many pixels', async () => {
    const bomb = await sharp({
      create: { width: 6000, height: 5000, channels: 3, background: '#000' },
    })
      .png()
      .toBuffer();
    expect(bomb.length).toBeLessThan(500_000);
    const response = await upload(bomb);
    expect(response.statusCode).toBe(413);
    expect(errorOf(response).message).toMatch(/24 megapixels/);
    expectNothingKept();
  });

  it('refuses two files in one request, no file, and a body that is not multipart', async () => {
    const data = await smallJpeg();
    const post = (payload: Buffer | string, headers: Record<string, string>) =>
      app.inject({
        method: 'POST',
        url: '/api/photos',
        payload,
        headers: { ...csrf, cookie, ...headers },
      });
    const two = await multipartOf({ data }, { data });
    const refused = await post(two.payload, two.headers);
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused).message).toBe('Envie uma foto por vez.');
    const none = await multipartOf();
    expect((await post(none.payload, none.headers)).statusCode).toBe(400);
    expect((await post('{}', { 'content-type': 'application/json' })).statusCode).toBe(400);
    expectNothingKept();
  });
});

describe('access and limits', () => {
  it('needs the session and the CSRF header', async () => {
    const file = await smallJpeg();
    expect((await upload(file, undefined, { cookie: '' })).statusCode).toBe(401);
    expect((await upload(file, undefined, { [CSRF_HEADER]: '' })).statusCode).toBe(403);
    expectNothingKept();
  });

  it('limits how many uploads start in a period, and says when to come back', async () => {
    for (let i = 0; i < MAX_UPLOADS; i++) {
      const gate = service.begin();
      if (!gate.allowed) throw new Error('should be allowed');
      gate.release();
    }
    clock += 60_000;
    const file = await smallJpeg();
    const response = await upload(file);
    expect(response.statusCode).toBe(429);
    expect(response.headers['retry-after']).toBe(String((UPLOAD_WINDOW_MS - 60_000) / 1000));
    clock += UPLOAD_WINDOW_MS;
    expect((await upload(file)).statusCode).toBe(201);
  });

  it('limits how many uploads are held at once', async () => {
    const gates = Array.from({ length: MAX_IN_FLIGHT }, () => service.begin());
    const file = await smallJpeg();
    expect((await upload(file)).statusCode).toBe(429);
    for (const gate of gates) if (gate.allowed) gate.release();
    expect((await upload(file)).statusCode).toBe(201);
  });

  it('frees the place of a phone that disconnects halfway', async () => {
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const { payload, headers } = await multipartOf({ data: await smallJpeg() });
    for (let i = 0; i < MAX_IN_FLIGHT + 1; i++) {
      await new Promise<void>((resolve) => {
        const req = httpRequest({
          port,
          method: 'POST',
          path: '/api/photos',
          headers: { ...csrf, ...headers, cookie, 'content-length': payload.length },
        });
        req.on('error', () => undefined);
        req.on('close', resolve);
        req.write(payload.subarray(0, payload.length / 2));
        setTimeout(() => req.destroy(), 50);
      });
    }
    await expect.poll(async () => (await upload(await smallJpeg())).statusCode).toBe(201);
    expect(rows()).toHaveLength(1);
  });
});

describe('files and rows stay together', () => {
  const jpeg = async () => ({
    image: await smallJpeg(),
    thumbnail: await smallJpeg(),
    width: 64,
    height: 48,
  });

  it('leaves no file when the row cannot be written', async () => {
    handle.sqlite.exec(
      "CREATE TRIGGER fail BEFORE INSERT ON photos BEGIN SELECT RAISE(ABORT, 'disk full'); END",
    );
    const response = await upload(await smallJpeg());
    expect(response.statusCode).toBe(500);
    expect(errorOf(response).code).toBe('INTERNAL_ERROR');
    expectNothingKept();
    handle.sqlite.exec('DROP TRIGGER fail');
    expect((await upload(await smallJpeg())).statusCode).toBe(201);
  });

  it('leaves no row and no picture when the thumbnail cannot be stored', async () => {
    const store = new PhotoStore(handle.db, root);
    const id = randomUUID();
    // A folder in the way makes the second move fail.
    mkdirSync(join(root, 'thumbs', `${id}.jpg`, 'x'), { recursive: true });
    const photo = await jpeg();
    expect(() => store.save(id, 'hash', clock, photo)).toThrow();
    expect(rows()).toEqual([]);
    expect(existsSync(join(root, `${id}.jpg`))).toBe(false);
  });

  it('undoes on start a save that a crash interrupted, and touches nothing else', async () => {
    const store = new PhotoStore(handle.db, root);
    const kept = store.save(randomUUID(), 'hash', clock, await jpeg());
    mkdirSync(join(root, '.incoming', kept.id)); // crashed right after the row
    const lost = randomUUID();
    mkdirSync(join(root, '.incoming', lost)); // crashed between the files and the row
    writeFileSync(join(root, `${lost}.jpg`), 'x');
    writeFileSync(join(root, 'thumbs', `${lost}.jpg`), 'x');
    writeFileSync(join(root, 'no-row.jpg'), 'x'); // e.g. an older database was restored

    new PhotoStore(handle.db, root);
    expect(filesOnDisk().sort()).toEqual([`${kept.id}.jpg`, `${kept.id}.jpg`, 'no-row.jpg'].sort());
    expect(readdirSync(join(root, '.incoming'))).toEqual([]);
    expect(store.findByHash('hash')).toEqual(kept);
  });
});
