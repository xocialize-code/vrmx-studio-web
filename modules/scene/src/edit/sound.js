// The sound of a place, such as a street or a fire: any file the browser can read, kept as a WAV, which every reader of a scene
// can play (VRMX-S §5). One of several minutes is made smaller, since it stays in the scene's file as it is.
import { wavInfo, writeWav } from '@vrmxg/audio';

/** Longer than this it is kept in one channel and at half the rate, seconds; longer than the other it isn't taken. */
const LONG = 40, LONGEST = 600;

/** @param {Uint8Array} bytes @returns {Promise<{ bytes: Uint8Array, seconds: number }>} */
export async function asWav(bytes) {
  const info = wavInfo(bytes); if (info && info.duration <= LONG) return { bytes, seconds: info.duration };
  let sound; const Offline = globalThis.OfflineAudioContext;
  try { sound = await new Offline(2, 1, 44100).decodeAudioData(bytes.slice().buffer); } catch { throw new Error('this sound can’t be read. MP3, M4A and WAV files can'); }
  if (sound.duration > LONGEST) throw new Error('it is longer than ten minutes. A shorter one that begins again is enough for a background');
  const long = sound.duration > LONG, rate = long ? 22050 : Math.min(44100, sound.sampleRate), ctx = new Offline(long ? 1 : Math.min(2, sound.numberOfChannels), Math.ceil(sound.duration * rate), rate), src = ctx.createBufferSource();
  src.buffer = sound; src.connect(ctx.destination); src.start(); const out = await ctx.startRendering();
  return { bytes: writeWav(Array.from({ length: out.numberOfChannels }, (_, i) => out.getChannelData(i)), out.sampleRate), seconds: sound.duration };
}
