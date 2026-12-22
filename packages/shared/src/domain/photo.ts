import { z } from 'zod';

/** Largest file `POST /api/photos` accepts. A 12 MP phone photo has 3 to 8 MB. */
export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

/** Name of the multipart field that carries the file. */
export const PHOTO_FIELD = 'photo';

/** A photo kept by the server. `width` and `height` are those of the stored picture. */
export const PhotoSchema = z.object({
  id: z.uuid(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  /** Unix epoch in milliseconds. */
  addedAt: z.number().int(),
});

export type Photo = z.infer<typeof PhotoSchema>;

/** Answer of `POST /api/photos`: 201 for a new photo, 200 when the same file was already there. */
export const PhotoUploadResponseSchema = z.object({
  photo: PhotoSchema,
  duplicate: z.boolean(),
});

export type PhotoUploadResponse = z.infer<typeof PhotoUploadResponseSchema>;
