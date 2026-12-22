import { describe, expect, it } from 'vitest';
import { describeMusicProviderContract } from '../../../test/provider-contracts.js';
import { FakeMusicProvider } from './fake-music-provider.js';

describeMusicProviderContract('fake', () => new FakeMusicProvider());

describe('FakeMusicProvider', () => {
  it('walks the playlist forward and back, wrapping around', async () => {
    const provider = new FakeMusicProvider();
    const first = (await provider.getNowPlaying()).track?.title;
    const second = (await provider.control('next')).track?.title;
    expect(second).not.toBe(first);
    expect((await provider.control('previous')).track?.title).toBe(first);
    expect((await provider.control('previous')).track?.title).not.toBe(first);
  });
});
