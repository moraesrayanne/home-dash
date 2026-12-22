import multipart from '@fastify/multipart';
import { MAX_PHOTO_BYTES, PHOTO_FIELD, PhotoUploadResponseSchema } from '@hd/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { AppError } from '../../app/errors.js';
import type { AppModule } from '../../app/types.js';
import type { PhotoService } from './photo-service.js';

type Guard = (request: FastifyRequest, reply: FastifyReply, done: (err?: Error) => void) => void;

/** A body that takes longer than this is dropped, so a stalled phone does not hold its place. */
const BODY_TIMEOUT_MS = 5 * 60_000;

const tooLarge = () =>
  new AppError(
    'PAYLOAD_TOO_LARGE',
    `Esta foto é grande demais. O máximo é ${MAX_PHOTO_BYTES / 1024 / 1024} MB.`,
  );

/** The single file of the request, in memory. Its name is never read. */
async function readFile(request: FastifyRequest): Promise<Buffer> {
  let file: Buffer | undefined;
  const timer = setTimeout(() => request.raw.destroy(), BODY_TIMEOUT_MS);
  try {
    for await (const part of request.files()) {
      const data = await part.toBuffer();
      if (part.fieldname === PHOTO_FIELD) file = data;
    }
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === 'FST_REQ_FILE_TOO_LARGE') throw tooLarge();
    if (code === 'FST_FILES_LIMIT') throw new AppError('BAD_REQUEST', 'Envie uma foto por vez.');
    // Anything else here is a body that is not valid multipart, or that stopped halfway.
    throw new AppError('BAD_REQUEST', 'O envio chegou incompleto. Tente de novo.');
  } finally {
    clearTimeout(timer);
  }
  if (file === undefined || file.length === 0) {
    throw new AppError('BAD_REQUEST', 'Nenhuma foto foi recebida.');
  }
  return file;
}

/**
 * `POST /api/photos` (RF-81): one photo per request, as multipart, behind the session guard and
 * the CSRF check (app/csrf.ts). Listing and serving come with E15-02.
 */
export function photosModule(service: PhotoService, requireSession: Guard): AppModule {
  return async (app) => {
    // Own scope: no other route accepts multipart.
    await app.register(async (scope) => {
      await scope.register(multipart, {
        limits: { files: 1, fields: 5, parts: 6, fieldSize: 1024, fileSize: MAX_PHOTO_BYTES },
      });

      scope.withTypeProvider<ZodTypeProvider>().post(
        '/api/photos',
        {
          preHandler: requireSession,
          schema: { response: { 200: PhotoUploadResponseSchema, 201: PhotoUploadResponseSchema } },
        },
        async (request, reply) => {
          const gate = service.begin();
          if (!gate.allowed) {
            reply.header('retry-after', String(Math.ceil(gate.retryAfterMs / 1000)));
            throw new AppError(
              'TOO_MANY_REQUESTS',
              'Muitas fotos em pouco tempo. Espere um pouco e tente de novo.',
            );
          }
          try {
            const file = await readFile(request);
            const result = await service.add(file);
            request.log.info(
              { photoId: result.photo.id, duplicate: result.duplicate, bytes: file.length },
              'photo received',
            );
            return await reply.status(result.duplicate ? 200 : 201).send(result);
          } finally {
            gate.release();
          }
        },
      );
    });
  };
}
