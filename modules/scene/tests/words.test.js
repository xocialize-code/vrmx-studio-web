import { describe, it, expect } from 'vitest';
import { licenceName, listed, notShown, readable, spokenSize } from '../src/scene/words.js';

describe('the words', () => {
  it('make names readable', () => { expect(readable('door-left')).toBe('Door left'); expect(readable('pair-1/stool_2')).toBe('Stool 2'); });
  it('say sizes as people do', () => { expect(spokenSize([0.45, 0.82, 0.5])).toBe('45 × 82 × 50 cm'); expect(spokenSize([12.4, 3, 0.25])).toBe('12.4 m × 3 m × 25 cm'); });
  it('count what is not shown, and leave out what nobody would miss', () => {
    expect(notShown(['Item', 'Marker', 'Character', 'Character', 'ParticleEmitter', 'AudioPlayer', 'Whatsit'], (t) => t !== 'Whatsit')).toEqual(['2 characters', '1 effect', '1 thing of a kind this version doesn’t know']);
    expect(listed(['2 characters', '1 sound', 'an effect'])).toBe('2 characters, 1 sound and an effect');
  });
  it('name the licences people meet', () => {
    expect(licenceName('https://creativecommons.org/licenses/by/4.0/')).toBe('CC BY 4.0');
    expect(licenceName('https://vrm.dev/licenses/1.0/')).toBe('VRM Public License 1.0');
    expect(licenceName('https://www.example.com/terms')).toBe('example.com');
    expect(licenceName('')).toBe('');
  });
});
