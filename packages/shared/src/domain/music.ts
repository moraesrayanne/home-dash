import { z } from 'zod';

/** What is playing now. `track` is absent when nothing is loaded. */
export const NowPlayingSchema = z.object({
  playing: z.boolean(),
  track: z
    .object({
      title: z.string().min(1),
      artist: z.string().min(1),
      album: z.string().optional(),
      durationMs: z.number().int().nonnegative(),
      /** Cover image URL, already safe for the tablet to load through the server. */
      artworkUrl: z.string().optional(),
    })
    .optional(),
  positionMs: z.number().int().nonnegative(),
});
export type NowPlaying = z.infer<typeof NowPlayingSchema>;

export const PLAYER_ACTIONS = ['play', 'pause', 'next', 'previous'] as const;
export const PlayerActionSchema = z.enum(PLAYER_ACTIONS);
export type PlayerAction = z.infer<typeof PlayerActionSchema>;
