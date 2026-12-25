// The page's copies of a scene's pictures go once the graphics card has them.
import { describe, expect, it } from 'vitest';
import { handOver } from '../src/stage/pictures.js';

const image = (width, height) => ({ width, height, closed: 0, close() { this.closed++; this.width = this.height = 0; } });
const texture = (source) => ({ source, get image() { return this.source.data; } });

describe('handing the pictures over', () => {
  it('lets an image go only after every texture that uses it is over, and keeps its size', () => {
    const shared = { data: image(2048, 1024) }, one = texture(shared), two = texture(shared), bitmap = shared.data, seen = [];
    expect(handOver({ initTexture: (t) => seen.push([t, t.image.width]) }, [one, two])).toBe(1);
    expect(seen).toEqual([[one, 2048], [two, 2048]]);
    expect(bitmap.closed).toBe(1);
    expect(one.image).toEqual({ width: 2048, height: 1024 });
  });
  it('leaves what is no bitmap, or gone already, alone', () => {
    const canvas = texture({ data: { width: 4, height: 4 } }), bitmap = texture({ data: image(8, 8) }), calls = [], renderer = { initTexture: (t) => calls.push(t) };
    expect(handOver(renderer, new Set([canvas, bitmap, texture({ data: null })]))).toBe(1);
    expect(handOver(renderer, [canvas, bitmap])).toBe(0);
    expect(calls).toEqual([bitmap]);
  });
});
