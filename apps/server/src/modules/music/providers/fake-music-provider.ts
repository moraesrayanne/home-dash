import type { NowPlaying, PlayerAction } from '@hd/shared';
import type { MusicProvider } from '../ports.js';

const TRACKS = [
  {
    title: 'Faixa de Teste Um',
    artist: 'Artista Sintético',
    album: 'Álbum Falso',
    durationMs: 180_000,
  },
  { title: 'Faixa de Teste Dois', artist: 'Artista Sintético', durationMs: 215_000 },
  {
    title: 'Faixa de Teste Três',
    artist: 'Banda Fictícia',
    album: 'Sem Internet',
    durationMs: 240_000,
  },
];

/** A three-track playlist in memory. Position does not advance by itself: it is deterministic. */
export class FakeMusicProvider implements MusicProvider {
  private index = 0;
  private playing = false;

  getNowPlaying(): Promise<NowPlaying> {
    return Promise.resolve({
      playing: this.playing,
      track: { ...TRACKS[this.index]! },
      positionMs: 0,
    });
  }

  control(action: PlayerAction): Promise<NowPlaying> {
    switch (action) {
      case 'play':
        this.playing = true;
        break;
      case 'pause':
        this.playing = false;
        break;
      case 'next':
        this.index = (this.index + 1) % TRACKS.length;
        break;
      case 'previous':
        this.index = (this.index - 1 + TRACKS.length) % TRACKS.length;
        break;
    }
    return this.getNowPlaying();
  }
}
