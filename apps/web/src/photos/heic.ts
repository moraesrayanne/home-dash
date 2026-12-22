/** Same longest side the server keeps, so the photo is reduced only once. */
const MAX_SIDE = 1920;
const JPEG_QUALITY = 0.92;

const HEIC_BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'];

async function isHeic(file: Blob): Promise<boolean> {
  const start = String.fromCharCode(...new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  return start.slice(4, 8) === 'ftyp' && HEIC_BRANDS.includes(start.slice(8, 12));
}

async function toJpeg(file: Blob): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((done) => canvas.toBlob(done, 'image/jpeg', JPEG_QUALITY));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The server cannot open HEIC, but Safari can: there the phone itself converts the photo to JPEG.
 * A browser that cannot open it sends the file as it is, and the server answers what to do.
 */
export async function convertHeic(file: Blob): Promise<Blob> {
  if (!(await isHeic(file))) return file;
  try {
    return (await toJpeg(file)) ?? file;
  } catch {
    return file;
  }
}
