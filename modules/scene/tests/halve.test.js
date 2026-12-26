// Where memory is short, a scene's pictures are shown half as wide; its files keep them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Mesh, MeshStandardMaterial, Texture } from 'three';
import { SMALL, halfOf, halve, handOver, picturesOf } from '../src/stage/pictures.js';

class Pixels { constructor(data, width, height) { Object.assign(this, { data, width, height }); } }
const image = (width, height = width) => ({ width, height, closed: 0, close() { this.closed++; } }), texture = (source) => ({ source });
let asked;
beforeEach(() => { asked = []; vi.stubGlobal('ImageData', Pixels); vi.stubGlobal('createImageBitmap', vi.fn(async (from, o) => { asked.push(o); return image(o.resizeWidth, o.resizeHeight); })); });
afterEach(() => vi.unstubAllGlobals());

describe('pictures at half their width', () => {
  it('makes an image smaller once for all the textures that share it, and lets the full one go', async () => {
    const full = image(1024, 512), shared = { data: full }, alone = { data: image(2048) };
    expect(await halve([texture(shared), texture(shared), texture(alone)])).toBe(2);
    expect([shared.data.width, shared.data.height, alone.data.width]).toEqual([512, 256, 1024]);
    expect(full.closed).toBe(1);
    // the bytes stay what they stand for: a normal map is no photograph
    expect(asked[0]).toMatchObject({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeQuality: 'high' });
  });
  it('leaves small ones alone, and what is compressed, missing or drawn by the page', async () => {
    const small = { data: image(SMALL) }, canvas = { data: { width: 1024, height: 1024 } }, packed = { data: image(1024) };
    expect(await halve([texture(small), texture(canvas), texture({ data: null }), { ...texture(packed), isCompressedTexture: true }])).toBe(0);
    expect([small.data.width, canvas.data.width, packed.data.width]).toEqual([SMALL, 1024, 1024]);
  });
  it('keeps the full one when it can’t be made smaller, or went to the card meanwhile', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {}), kept = { data: image(1024) }, over = { data: image(1024) }, made = image(512);
    createImageBitmap.mockRejectedValueOnce(new Error('no memory')).mockImplementationOnce(async () => { handOver({ initTexture() {} }, [texture(over)]); return made; });
    expect(await halve([texture(kept), texture(over)])).toBe(0);
    expect(kept.data).toMatchObject({ width: 1024, closed: 0 }); expect(over.data).toEqual({ width: 1024, height: 1024 }); expect(made.closed).toBe(1); expect(info).toHaveBeenCalledOnce();
  });
  it('gives a picture with transparency the mean of its pixels, and colours only from what is seen', async () => {
    const px = (...p) => new Uint8ClampedArray(p.flat()), half = halfOf(new Pixels(px([200, 0, 0, 255], [0, 90, 0, 0], [100, 0, 0, 255], [0, 90, 0, 0]), 2, 2), 1, 1);
    expect([...half.data]).toEqual([150, 0, 0, 128]);
    expect([...halfOf(new Pixels(px([10, 20, 30, 0], [30, 40, 50, 0]), 2, 1), 1, 1).data]).toEqual([20, 30, 40, 0]);   // nothing is seen: its colour stays all the same
    const odd = halfOf(new Pixels(new Uint8ClampedArray(5 * 3 * 4).fill(70), 5, 3), 3, 2); expect([odd.width, odd.height, new Set(odd.data).size]).toEqual([3, 2, 1]);
    const one = { data: new Pixels(new Uint8ClampedArray(512 * 512 * 4), 512, 512) }; expect(await halve([texture(one)])).toBe(1); expect(one.data).toBeInstanceOf(Pixels); expect(one.data.width).toBe(256);
  });
  it('finds each picture of a model once, also behind a look', () => {
    const t = new Texture(), n = new Texture(), a = new Mesh(undefined, new MeshStandardMaterial({ map: t, normalMap: n })), b = new Mesh(undefined, new MeshStandardMaterial());
    b.userData.own = new MeshStandardMaterial({ map: t }); a.add(b);
    expect([...picturesOf([a, undefined])]).toEqual([t, n]);
  });
});
