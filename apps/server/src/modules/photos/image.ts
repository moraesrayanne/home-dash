import sharp from 'sharp';
import { AppError } from '../../app/errors.js';

/** Longest side of the stored picture (RF-81). Smaller pictures keep their size. */
export const MAX_SIDE = 1920;
/** Longest side of the thumbnail. */
export const THUMBNAIL_SIDE = 480;

/**
 * Pixel limits, checked in the header before decoding: a file of a few KB can expand to
 * gigabytes. A baseline JPEG is decoded in strips, so it can be large (50 MP phones). The other
 * formats may need the whole picture in memory, up to 8 bytes per pixel.
 */
export const MAX_PIXELS = 52_000_000;
export const MAX_PIXELS_WHOLE = 24_000_000;

const DECODE_TIMEOUT_SECONDS = 30;

// The container has 1 CPU and 512 MB: no cache between photos, one thread per photo.
sharp.cache(false);
sharp.concurrency(1);

export type ImageType = 'jpeg' | 'png' | 'webp';

export interface ProcessedPhoto {
  image: Buffer;
  thumbnail: Buffer;
  width: number;
  height: number;
}

const HEIC_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

/** The type by the first bytes. The name and the declared type of the upload are never used. */
export function detectType(file: Buffer): ImageType | 'heic' | undefined {
  if (file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpeg';
  if (file.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  const ascii = file.toString('latin1', 0, 12);
  if (ascii.startsWith('RIFF') && ascii.endsWith('WEBP')) return 'webp';
  if (ascii.slice(4, 8) === 'ftyp' && HEIC_BRANDS.has(ascii.slice(8, 12))) return 'heic';
  return undefined;
}

const unreadable = () =>
  new AppError(
    'BAD_REQUEST',
    'Não foi possível abrir esta foto. O arquivo pode estar corrompido ou incompleto.',
  );

function assertSupported(file: Buffer): void {
  const type = detectType(file);
  // The prebuilt sharp has no HEVC decoder (patents), so an iPhone HEIC cannot be opened here.
  // The upload page converts it on the phone; this is the answer when it could not.
  if (type === 'heic') {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      'Esta foto está em HEIC e não pôde ser convertida. Envie pelo Safari do iPhone ou salve como JPEG.',
    );
  }
  if (type === undefined) {
    throw new AppError(
      'UNSUPPORTED_MEDIA_TYPE',
      'Este arquivo não é uma foto aceita. Envie JPEG, PNG ou WebP.',
    );
  }
}

/**
 * Turns an upload into the two pictures that are kept. Both are new JPEGs: sharp copies no
 * metadata unless asked, so EXIF, GPS, XMP and ICC are gone (colors are converted to sRGB).
 */
export async function processPhoto(file: Buffer): Promise<ProcessedPhoto> {
  assertSupported(file);

  // `error` refuses a truncated file but forgives harmless oddities of some cameras.
  const options = { failOn: 'error', limitInputPixels: MAX_PIXELS } as const;
  let pixels: number;
  let whole: boolean;
  try {
    // Without the limit here, so that a huge picture gets its own message below.
    const meta = await sharp(file, { ...options, limitInputPixels: false }).metadata();
    pixels = meta.width * meta.height;
    whole = meta.format !== 'jpeg' || meta.isProgressive;
  } catch {
    throw unreadable();
  }
  const limit = whole ? MAX_PIXELS_WHOLE : MAX_PIXELS;
  if (pixels > limit) {
    throw new AppError(
      'PAYLOAD_TOO_LARGE',
      `Esta foto tem resolução alta demais. O máximo para este tipo é ${limit / 1_000_000} megapixels.`,
    );
  }

  try {
    const { data: image, info } = await sharp(file, options)
      .timeout({ seconds: DECODE_TIMEOUT_SECONDS })
      // Applies the EXIF orientation to the pixels, before the metadata is dropped.
      .autoOrient()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 82 })
      .toBuffer({ resolveWithObject: true });
    const thumbnail = await sharp(image)
      .resize({
        width: THUMBNAIL_SIDE,
        height: THUMBNAIL_SIDE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 75 })
      .toBuffer();
    return { image, thumbnail, width: info.width, height: info.height };
  } catch {
    throw unreadable();
  }
}
