import type { NowPlaying, PlayerAction } from '@hd/shared';

/** Where "now playing" comes from (Spotify, a fake...). */
export interface MusicProvider {
  getNowPlaying(): Promise<NowPlaying>;
  /** Applies a player action and returns the resulting state. */
  control(action: PlayerAction): Promise<NowPlaying>;
}
