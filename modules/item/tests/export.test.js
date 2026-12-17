// Export (src/outfit/export.js) and the preview's skin hiding (src/outfit/preview.js shownTriangles), in Node: an
// outfit's garments written as .vrmxw items that vrmx-core checks clean, an apron built to clear the dress under it,
// and covered skin left out triangle by triangle, whatever numbering the drawn index uses.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { outfitBody, recipeOfItem, picturesOfItem, makeGarment, rebuildFromDocument, buildOutfit, bakePart, encodePng, partLooks, needsBake, liningLook, coveredWith } from '@vrmxa-core/outfit/index.js';
import { parseGlb } from '@vrmxa-core/glb.js';
import { createOutfit } from '../src/outfit/doc.js';
import { exportItems, itemFileName } from '../src/outfit/export.js';
import { shownTriangles, bakedTexture } from '../src/outfit/preview.js';
import { keptPicture } from '../src/outfit/pictures.js';

const spec = fileURLToPath(new URL('../../../../vrmx-specification/', import.meta.url));
const specVrm = new Uint8Array(readFileSync(`${spec}assets/spec/spec.vrm`));
const META = { authors: ['Test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' };
let body;
beforeAll(() => { body = outfitBody(specVrm); });

describe('export', () => {
  it('writes every garment as an item that checks clean, the apron clearing the dress', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'apron', 'witchhat', 'boots'] });
    o.commands.setValue(o.state.garments[0].id, 'flare', 0.6);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    expect(out.map((r) => r.fileName)).toEqual(['dress.vrmxw', 'apron.vrmxw', 'witch-hat.vrmxw', 'boots.vrmxw']);
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    expect(out.map((r) => r.item.manifest.type)).toEqual(['dress', 'bodyAccessory', 'hat', 'shoes']);
    expect((await recipeOfItem(out[1].item)).build.under).toBe(0.6);
  });

  it('writes only the garments asked for, still clearing what is under them; names files apart', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt', 'robe', 'skirt'] });
    o.commands.setValue(o.state.garments[2].id, 'flare', 0.8);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body, ids: [o.state.garments[1].id] });
    expect(out.length).toBe(1);
    expect((await recipeOfItem(out[0].item)).build.under).toBe(0.8);
    const both = await exportItems(specVrm, o.state.garments, { meta: META, body, ids: [o.state.garments[0].id, o.state.garments[2].id] });
    expect(both.map((r) => r.fileName)).toEqual(['skirt.vrmxw', 'skirt-2.vrmxw']);
  });

  it('underwear and swimwear export clean in the slot inner, a top and a bottom under a tank top (VRMX-A D51, VRMX-W W51)', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tank', 'bra', 'briefs', 'swimsuit'] });
    o.commands.setValue(o.state.garments[3].id, 'straps', 'halter');
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    expect(out.map((r) => r.fileName)).toEqual(['tank-top.vrmxw', 'bra-or-bikini-top.vrmxw', 'briefs-or-bikini-bottoms.vrmxw', 'swimsuit.vrmxw']);
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    expect(out.map((r) => [r.item.manifest.slot, r.item.manifest.type])).toEqual([['tops', 'top'], ['inner', 'innerTop'], ['inner', 'innerBottom'], ['inner', 'innerSuit']]);
    const kept = await recipeOfItem(out[3].item);
    expect(JSON.stringify(kept)).toContain('"straps":"halter"');
  });

  it('builds each garment over the ones it is worn over and keeps their recipes', async () => {
    const o = createOutfit();
    // (over a sweatshirt: over a T-shirt the jacket is not pushed, the edge rule keeping it off the sleeves' ends, VRMX-A D49)
    o.commands.newOutfit({ presets: ['jacket', 'hoodie', 'boots'] });
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs.map((d) => d.build.over.map((x) => x.preset))).toEqual([['hoodie'], [], []]);
    // the jacket as written is the jacket rebuilt from what it keeps
    const again = rebuildFromDocument(body, docs[0]);
    const whole = buildOutfit(body, o.state.garments.map((g) => g.recipe))[0];
    expect(again.parts[0].position).toEqual(whole.parts[0].position);
    expect(whole.cleared.moved).toBeGreaterThan(0);
  });

  it('a cardigan over a shirt exports clean, written to go over it, its front open in the model and its buttons painted', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['cardigan', 'shirt', 'skirt'] });
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs[0].build.over.map((x) => x.preset).sort()).toEqual(['shirt', 'skirt']);
    expect(out.map((r) => r.item.manifest.layer ?? 0)).toEqual([1, 0, 0]);
    const built = buildOutfit(body, o.state.garments.map((g) => g.recipe))[0];
    expect(Object.keys(built.parts[0].edges)).toContain('front');
    expect(rebuildFromDocument(body, docs[0]).parts[0].position).toEqual(built.parts[0].position);
    expect(partLooks(o.state.garments[0].recipe.look, built.parts).map(needsBake)[0]).toBe(true);
  });

  it('a dress with a collar and cuffs exports clean: the bands parts of their own, in their own colour', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'shirt'] });
    const [dress, shirt] = o.state.garments;
    o.commands.setValue(dress.id, 'collar', 'round');
    o.commands.setValue(dress.id, 'cuff', 'band');
    o.commands.setTrimAt(dress.id, []);
    o.commands.setValue(shirt.id, 'collar', 'flat');
    o.commands.setValue(shirt.id, 'cuff', 'turned');
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs.map((d) => [d.recipe.values.collar, d.recipe.values.cuff])).toEqual([['round', 'band'], ['flat', 'turned']]);
    // the dress: nothing painted, the cloth's flat colour and the bands' own
    const built = makeGarment(body, dress.recipe);
    expect(built.parts.map((p) => p.name)).toEqual(['shell', 'skirt', 'collar', 'cuff']);
    expect(partLooks(dress.recipe.look, built.parts).map(needsBake)).toEqual([false, false, false, false]);
    const { json } = parseGlb(out[0].item.entries.get('model.glb'));
    expect(json.meshes[0].primitives.map((p) => p.material)).toEqual([0, 0, 1, 1]);
    expect(json.images).toBeUndefined();
    expect('bake' in docs[0]).toBe(false);
    expect(rebuildFromDocument(body, docs[0]).parts.map((p) => p.name)).toEqual(['shell', 'skirt', 'collar', 'cuff']);
    // a bow at the collar is painted on the collar too, so it lies on it: the cloth and the collar are textures,
    // the cuffs stay flat
    o.commands.setBow(dress.id, '#b23a48');
    const bowed = await exportItems(specVrm, [o.state.garments[0]], { meta: META, body });
    expect(bowed[0].findings).toEqual([]);
    const bj = parseGlb(bowed[0].item.entries.get('model.glb')).json;
    expect(bj.meshes[0].primitives.map((p) => !!bj.materials[p.material].pbrMetallicRoughness.baseColorTexture)).toEqual([true, true, true, false]);
    expect((await recipeOfItem(bowed[0].item)).bake).toBeGreaterThan(0);
  });

  it('a jacket with lapels and a robe with a shawl collar export clean, the collar a part of its own', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['jacket', 'robe'] });
    const [jacket, robe] = o.state.garments;
    o.commands.setValue(jacket.id, 'collar', 'flat');
    o.commands.setBandColour(jacket.id, 'collar', '#f4f1ea');
    o.commands.setValue(robe.id, 'collar', 'round');
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs.map((d) => d.recipe.values.collar)).toEqual(['flat', 'round']);
    const built = docs.map((d) => rebuildFromDocument(body, d));
    expect(built[0].parts.map((p) => p.name)).toEqual(['shell', 'collar']);
    expect(built[1].parts.map((p) => p.name)).toEqual(['shell', 'skirt', 'collar']);
    // the lapels come down the front to the break, under the bust: lower than a top's collar would
    const low = (part) => { let y = Infinity; for (let i = 1; i < part.position.length; i += 3) y = Math.min(y, part.position[i]); return y; };
    for (const g of built) expect(low(g.parts.at(-1))).toBeLessThan(g.landmarks.underbustY + 0.02);
  });

  it('a dress with a frill and a petticoat exports clean: each a part of its own, with the shade of its folds painted', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['dress', 'apron'] });
    const [dress, apron] = o.state.garments;
    o.commands.setValue(dress.id, 'frill', 0.5);
    o.commands.setValue(dress.id, 'petticoat', 0.5);
    o.commands.setTrimAt(dress.id, []);
    o.commands.setValue(apron.id, 'frill', 0.6);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs.map((d) => [d.recipe.values.frill, d.recipe.values.petticoat])).toEqual([[0.5, 0.5], [0.6, undefined]]);
    // the dress: flat cloth, and with no trim asked the frill and the petticoat are still textures (their folds' shade)
    const built = makeGarment(body, dress.recipe);
    expect(built.parts.map((p) => p.name)).toEqual(['shell', 'skirt', 'frill', 'petticoat']);
    expect(partLooks(dress.recipe.look, built.parts).map(needsBake)).toEqual([false, false, true, true]);
    const { json, bin } = parseGlb(out[0].item.entries.get('model.glb'));
    expect(json.meshes[0].primitives.map((p) => !!json.materials[p.material].pbrMetallicRoughness.baseColorTexture)).toEqual([false, false, true, true]);
    expect(json.images.length).toBe(2);
    expect(docs[0].bake).toBe(4);
    expect(rebuildFromDocument(body, docs[0]).parts.map((p) => p.name)).toEqual(['shell', 'skirt', 'frill', 'petticoat']);
    // the frill's picture in the item is the bake the stage draws (src/outfit/preview.js bakes each part by its own look)
    const baked = bakePart(built.parts[2], partLooks(dress.recipe.look, built.parts)[2]);
    const png = encodePng(baked.width, baked.height, baked.rgb), view = json.bufferViews[json.images[0].bufferView];
    expect(Buffer.compare(Buffer.from(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)), Buffer.from(png))).toBe(0);
    // the apron's frill is a part of the apron, and the apron still clears the dress
    const aj = parseGlb(out[1].item.entries.get('model.glb')).json;
    expect(aj.meshes[0].primitives.length).toBe(makeGarment(body, apron.recipe).parts.length);
    expect(makeGarment(body, apron.recipe).parts.map((p) => p.name)).toContain('frill');
    expect(docs[1].bake).toBe(4);
  });

  it('a lined sweatshirt with a hood exports clean, alone and under a jacket: the hood a part of its own, the lining painted inside its rim', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['hoodie', 'jacket'] });
    const [top, jacket] = o.state.garments;
    o.commands.setValue(top.id, 'hood', 'down');
    o.commands.setValue(top.id, 'hoodSize', 0.7);
    o.commands.setTrimAt(top.id, []);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs.map((d) => [d.recipe.values.hood, d.recipe.values.hoodSize])).toEqual([['down', 0.7], [undefined, undefined]]);
    // unlined and with no trim asked, a hood in plain cloth is a flat material: nothing is painted
    const built = makeGarment(body, top.recipe);
    expect(built.parts.map((p) => p.name)).toEqual(['shell', 'hood']);
    expect(partLooks(top.recipe.look, built.parts).map(needsBake)).toEqual([false, false]);
    expect(parseGlb(out[0].item.entries.get('model.glb')).json.images).toBe(undefined);
    expect('bake' in docs[0]).toBe(false);
    // the jacket is built as over the same top without its hood, and keeps the top's recipe, hood and all
    expect(docs[1].build.over.map((r) => r.values.hood)).toEqual(['down']);
    const pair = buildOutfit(body, [top.recipe, jacket.recipe]);
    const bare = buildOutfit(body, [{ ...top.recipe, values: { ...top.recipe.values, hood: 'none' } }, jacket.recipe]);
    pair[1].parts.forEach((p, k) => expect(Buffer.compare(Buffer.from(p.position.buffer), Buffer.from(bare[1].parts[k].position.buffer)), p.name).toBe(0));
    // lined, the inside of the hood's rim is painted: the hood's cloth is the item's one texture, the bake the stage draws
    o.commands.setLining(top.id, true);
    const lined = await exportItems(specVrm, [top], { meta: META, body });
    expect(lined[0].findings).toEqual([]);
    const looks = partLooks(top.recipe.look, built.parts);
    expect(looks.map(needsBake)).toEqual([false, true]);
    const { json, bin } = parseGlb(lined[0].item.entries.get('model.glb'));
    // each part's cloth and its lining behind it
    expect(json.meshes[0].primitives.map((p) => !!json.materials[p.material].pbrMetallicRoughness.baseColorTexture)).toEqual([false, false, true, false]);
    expect(json.images.length).toBe(1);
    expect((await recipeOfItem(lined[0].item)).bake).toBe(4);
    const baked = bakePart(built.parts[1], looks[1]);
    const png = encodePng(baked.width, baked.height, baked.rgb), view = json.bufferViews[json.images[0].bufferView];
    expect(Buffer.compare(Buffer.from(bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength)), Buffer.from(png))).toBe(0);
    expect(rebuildFromDocument(body, await recipeOfItem(lined[0].item)).parts.map((p) => p.name)).toEqual(['shell', 'hood']);
  });

  it('a patterned, trimmed garment exports clean with a texture per part, the same the stage draws', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['hoodie', 'jacket'] }); // (over a sweatshirt, which pushes it: as above)
    const jacket = o.state.garments[1];
    o.commands.setPattern(jacket.id, { type: 'plaid' });
    o.commands.setTrimWidth(jacket.id, 0.02);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    // the jacket is built clearing the sweatshirt; its rest shape and uvs are its own, so its bake is the one the stage
    // keeps when only the cloth under it changes
    const over = buildOutfit(body, o.state.garments.map((g) => g.recipe))[1];
    const alone = makeGarment(body, jacket.recipe);
    expect(over.cleared.moved).toBeGreaterThan(0);
    const a = bakePart(over.parts[0], jacket.recipe.look), b = bakePart(alone.parts[0], jacket.recipe.look);
    expect(Buffer.compare(Buffer.from(a.rgb), Buffer.from(b.rgb))).toBe(0);
    expect(a.uv).toEqual(b.uv);
    // the stage's texture is the bake's pixels with an opaque alpha
    const t = bakedTexture(a);
    expect([t.image.width, t.image.height]).toEqual([a.width, a.height]);
    expect(Array.from(t.image.data.slice(0, 8))).toEqual([a.rgb[0], a.rgb[1], a.rgb[2], 255, a.rgb[3], a.rgb[4], a.rgb[5], 255]);
  });

  it('a garment with a lace edge exports clean: its part cut out (MASK), the picture with its alpha the one the stage draws, a lining with the same holes', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt'] });
    const [tee, skirt] = o.state.garments;
    o.commands.setLace(tee.id, { on: true });
    o.commands.setLace(tee.id, { at: ['neck', 'cuff', 'hem'], width: 0.02 });
    o.commands.setLining(tee.id, true);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const doc = await recipeOfItem(out[0].item);
    expect(doc.recipe.look.lace).toEqual({ color: '#f4f1ea', width: 0.02, at: ['neck', 'cuff', 'hem'] });
    expect(doc.bake).toBe(4);
    const { json, bin } = parseGlb(out[0].item.entries.get('model.glb'));
    // the cloth and its lining: both cut out at one half, each with a picture of its own
    const mats = json.meshes[0].primitives.map((p) => json.materials[p.material]);
    expect(mats.map((m) => [m.alphaMode, m.alphaCutoff, !!m.pbrMetallicRoughness.baseColorTexture])).toEqual([['MASK', 0.5, true], ['MASK', 0.5, true]]);
    expect(json.images.length).toBe(2);
    const bytes = (k) => { const v = json.bufferViews[json.images[k].bufferView]; return Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)); };
    // the pictures are the bakes the stage draws, with their alpha
    const built = makeGarment(body, tee.recipe), own = partLooks(tee.recipe.look, built.parts)[0];
    const baked = bakePart(built.parts[0], own), inside = bakePart(built.parts[0], liningLook(own));
    expect(baked.alpha).toBeTruthy();
    expect(Buffer.compare(bytes(0), Buffer.from(encodePng(baked.width, baked.height, baked.rgb, baked.alpha)))).toBe(0);
    expect(Buffer.compare(bytes(1), Buffer.from(encodePng(inside.width, inside.height, inside.rgb, inside.alpha)))).toBe(0);
    expect(Buffer.compare(Buffer.from(inside.alpha), Buffer.from(baked.alpha))).toBe(0);
    // (a PNG with alpha: colour type 6)
    expect(bytes(0)[25]).toBe(6);
    // the stage's texture keeps the alpha and says so; one without holes does not
    const t = bakedTexture(baked);
    expect(t.userData.cutOut).toBe(true);
    let holes = 0;
    for (let i = 0; i < baked.width * baked.height; i++) { expect(t.image.data[4 * i + 3]).toBe(baked.alpha[i]); if (baked.alpha[i] < 128) holes++; }
    expect(holes).toBeGreaterThan(1000);
    expect(bakedTexture(bakePart(built.parts[0], { ...own, lace: null })).userData.cutOut).toBeUndefined();
    // the skin under the lace is drawn: the stage hides less than the garment covers
    const hid = coveredWith(built, tee.recipe.look);
    let shown = 0;
    for (let i = 0; i < hid.length; i++) if (built.covered[i] && !hid[i]) shown++;
    expect(shown).toBeGreaterThan(20);
    // the skirt beside it has no lace: opaque as it was, no picture
    const sj = parseGlb(out[1].item.entries.get('model.glb')).json;
    expect(sj.materials.map((m) => m.alphaMode ?? 'OPAQUE')).toEqual(sj.materials.map(() => 'OPAQUE'));
    expect(skirt.recipe.look.lace).toBe(null);
    // rebuilt from its document the item is the same
    expect(rebuildFromDocument(body, doc).parts.map((p) => p.name)).toEqual(['shell']);
  });

  it('a braided jacket with buttons at its turned cuffs, a bordered skirt and laced boots export clean, each picture the one the stage draws', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['jacket', 'skirt', 'boots'] });
    const [jacket, skirt, boots] = o.state.garments;
    o.commands.setValue(jacket.id, 'open', 0);
    o.commands.setValue(jacket.id, 'cuff', 'turned');
    o.commands.setClosure(jacket.id, { type: 'braid', colour: '#d9b44a' });
    o.commands.setCuffButtons(jacket.id, { count: 2 });
    o.commands.setBorder(skirt.id, { on: true });
    o.commands.setBorder(skirt.id, { motif: 'key', width: 0.025 });
    o.commands.setClosure(boots.id, { type: 'lacing' });
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const docs = await Promise.all(out.map((r) => recipeOfItem(r.item)));
    expect(docs[0].recipe.look).toMatchObject({ closure: { type: 'braid', color: '#d9b44a' }, cuffButtons: { color: '#d9b44a', count: 2 } });
    expect(docs[1].recipe.look.border).toMatchObject({ width: 0.025, motif: 'key', at: ['hem'] });
    expect(docs[2].recipe.look.closure).toEqual({ type: 'lacing', color: '#f4f1ea' });
    for (const d of docs) expect(d.bake).toBe(4);
    // every picture in each item is the bake of one of its parts, as the stage draws it; nothing is cut out
    for (const [k, g] of o.state.garments.entries()) {
      const { json, bin } = parseGlb(out[k].item.entries.get('model.glb'));
      expect(json.materials.map((m) => m.alphaMode ?? 'OPAQUE')).toEqual(json.materials.map(() => 'OPAQUE'));
      const built = makeGarment(body, g.recipe), looks = partLooks(g.recipe.look, built.parts);
      const want = built.parts.map((part, i) => (needsBake(looks[i]) ? bakePart(part, looks[i]) : null)).filter(Boolean)
        .map((b) => Buffer.from(encodePng(b.width, b.height, b.rgb, b.alpha)).toString('base64'));
      const got = (json.images || []).map((im) => { const v = json.bufferViews[im.bufferView]; return Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)).toString('base64'); });
      expect(got.length, g.recipe.preset).toBe(want.length);
      expect(got.sort(), g.recipe.preset).toEqual(want.sort());
      expect(rebuildFromDocument(body, docs[k]).parts.map((p) => p.name)).toEqual(built.parts.map((p) => p.name));
    }
    // the jacket's two painted parts: its cloth (the braid) and its cuffs (the buttons)
    const jb = makeGarment(body, jacket.recipe);
    expect(partLooks(jacket.recipe.look, jb.parts).map((l, i) => [jb.parts[i].name, !!l.cuffButtons])).toEqual([['shell', false], ['cuff', true]]);
  });

  it('a garment with a picture pattern exports clean and keeps its picture; one worn over it keeps none', async () => {
    // a picture drawn here: a dark bar across the top of a pale field, clear at its right edge
    const w = 32, h = 16, data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(x >= 28 ? [0, 0, 0, 0] : y < 4 ? [30, 40, 90, 255] : [235, 225, 200, 255], (y * w + x) * 4);
    const pic = await keptPicture({ width: w, height: h, data });
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'jacket'] });
    const [tee, jacket] = o.state.garments;
    o.commands.setPattern(tee.id, { picture: pic, scale: 2 });
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body, pictures: o.pictures() });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    // the shirt's item: its recipe names the picture, the picture is beside it, byte for byte
    const doc = await recipeOfItem(out[0].bytes);
    expect(doc.recipe.look.pattern).toEqual({ type: 'image', scale: 2, image: pic.id });
    expect(doc.pictures).toEqual({ [pic.id]: `pictures/${pic.id}.png` });
    const kept = await picturesOfItem(out[0].bytes);
    expect(Object.keys(kept)).toEqual([pic.id]);
    expect(Buffer.compare(Buffer.from(kept[pic.id]), Buffer.from(pic.png))).toBe(0);
    // the jacket is built over the shirt and keeps the shirt's recipe, not its picture
    expect(await picturesOfItem(out[1].bytes)).toEqual({});
    expect((await recipeOfItem(out[1].bytes)).pictures).toBeUndefined();
    // the item's texture is the one the stage draws: the same bake, with the outfit's tile
    const built = makeGarment(body, tee.recipe);
    const look = partLooks(JSON.parse(JSON.stringify(tee.recipe.look)), built.parts)[0];
    expect(needsBake(look)).toBe(true);
    const b = bakePart(built.parts[0], look, { pictures: o.tiles() });
    const png = encodePng(b.width, b.height, b.rgb, b.alpha);
    const item = parseGlb(out[0].item.entries.get('model.glb'));
    const images = (item.json.images || []).map((im) => { const v = item.json.bufferViews[im.bufferView]; return item.bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength); });
    expect(images.some((im) => Buffer.compare(Buffer.from(im), Buffer.from(png)) === 0)).toBe(true);
    // both of the picture's colours are on the cloth
    const seen = new Set();
    for (let i = 0; i < b.rgb.length; i += 3) seen.add(b.rgb[i] < 80 ? 'bar' : b.rgb[i] > 200 ? 'field' : 'between');
    expect(seen.has('bar') && seen.has('field')).toBe(true);
    // without its picture the export stops, naming the garment; a garment that needs none still exports
    await expect(exportItems(specVrm, o.state.garments, { meta: META, body })).rejects.toThrow(/T-shirt names a picture this outfit doesn't hold/);
    const alone = await exportItems(specVrm, o.state.garments, { meta: META, body, ids: [jacket.id] });
    expect(alone.map((r) => r.findings)).toEqual([[]]);
  });

  it('a skirt with a slit exports clean: an opening in its own part, with the slit in the recipe it keeps', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['skirt', 'skirt'] });
    const [a, b] = o.state.garments.map((g) => g.id);
    for (const id of [a, b]) { o.commands.setValue(id, 'length', 0.9); o.commands.setValue(id, 'flare', 0); }
    o.commands.setValue(b, 'slit', 'sides'); o.commands.setValue(b, 'slitSize', 0.8);
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    const doc = await recipeOfItem(out[1].item);
    expect(doc.recipe.values).toMatchObject({ slit: 'sides', slitSize: 0.8 });
    expect('slit' in (await recipeOfItem(out[0].item)).recipe.values).toBe(false);
    // the same vertices as the skirt with none, and fewer faces
    const tris = (item) => { const { json } = parseGlb(item.entries.get('model.glb')); return json.meshes.flatMap((m) => m.primitives).map((p) => [json.accessors[p.attributes.POSITION].count, json.accessors[p.indices].count]); };
    const plain = tris(out[0].item), slit = tris(out[1].item);
    expect(slit.map((x) => x[0])).toEqual(plain.map((x) => x[0]));
    expect(slit[0][1]).toBeLessThan(plain[0][1]);
    // built again from the document it keeps, it has the same opening (the same faces; it was built over the first
    // skirt, so its cloth is not where the skirt alone would be)
    const again = rebuildFromDocument(body, doc);
    const made = makeGarment(body, o.state.garments[1].recipe);
    expect(again.parts[0].index).toEqual(made.parts[0].index);
    expect(again.parts[0].count).toBe(slit[0][0]);
  });

  it('a top worn out exports clean over its skirt, keeps the choice; tucked in again it is the item never touched', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt'] });
    const top = o.state.garments[0].id;
    const files = (r) => [...r.item.entries.keys()].sort().map((k) => [k, Buffer.from(r.item.entries.get(k)).toString('base64')]);
    const first = await exportItems(specVrm, o.state.garments, { meta: META, body });
    o.commands.setValue(top, 'tuck', 'out');
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body });
    for (const r of out) expect(r.findings, r.fileName).toEqual([]);
    expect((await recipeOfItem(out[0].item)).recipe.values.tuck).toBe('out');
    // worn out the top is built over the skirt, and the skirt over nothing: both are other meshes than tucked in
    expect((await recipeOfItem(out[0].item)).build.over.map((r) => r.preset)).toEqual(['skirt']);
    expect((await recipeOfItem(out[1].item)).build?.over || []).toEqual([]);
    expect((await recipeOfItem(first[1].item)).build.over.map((r) => r.preset)).toEqual(['tshirt']);
    expect(files(out[0])).not.toEqual(files(first[0]));
    // tucked in again: every file of both items is the file it was
    o.commands.setValue(top, 'tuck', 'in');
    const again = await exportItems(specVrm, o.state.garments, { meta: META, body });
    again.forEach((r, k) => expect(files(r), r.fileName).toEqual(files(first[k])));
    expect('tuck' in (await recipeOfItem(again[0].item)).recipe.values).toBe(false);
  });

  it('refuses without an author and a licence', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['socks'] });
    await expect(exportItems(specVrm, o.state.garments, { meta: { authors: [' '], licenseUrl: 'x' }, body })).rejects.toThrow(/authors/);
    expect(itemFileName('Élan Coat!')).toBe('elan-coat.vrmxw');
  });
});

describe('skin hiding', () => {
  it('leaves out the triangles whose three vertices are covered, copied from the drawn index', () => {
    const built = makeGarment(body, { version: 1, family: 'top', style: 'regular', values: {}, look: {} });
    const keep = shownTriangles(body.index, built.covered);
    const all = body.index.length / 3;
    let gone = 0;
    for (let t = 0; t < body.index.length; t += 3) if (built.covered[body.index[t]] && built.covered[body.index[t + 1]] && built.covered[body.index[t + 2]]) gone++;
    expect(gone).toBeGreaterThan(all * 0.05);
    expect(keep.length / 3).toBe(all - gone);
    // a renumbered drawn index (as three-vrm's removeUnnecessaryVertices leaves it): the same triangles come out renumbered
    const drawn = body.index.map((v) => v + 7);
    expect([...shownTriangles(body.index, built.covered, drawn)]).toEqual([...keep].map((v) => v + 7));
    expect(shownTriangles(body.index, null, drawn)).toEqual(drawn);
  });
});

describe('export keeps an item\'s identity (slice 8)', () => {
  it('gives a garment the id it was made into before, at the revision asked for', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt'] });
    const [a] = await exportItems(specVrm, o.state.garments, { meta: META, body, ids: [o.state.garments[0].id] });
    const m = a.item.manifest;
    const refs = { [o.state.garments[0].id]: { id: m.id, revision: (m.revision ?? 1) + 1, created: m.created } };
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body, refs });
    expect(out[0].item.manifest).toMatchObject({ id: m.id, revision: (m.revision ?? 1) + 1, created: m.created });
    expect(out[0].findings).toEqual([]);
    expect(out[1].item.manifest.id).not.toBe(m.id);
  });
});

describe('export gives an item its picture', () => {
  it('keeps the stage\'s picture of a garment as the item\'s thumbnail, still checking clean', async () => {
    const o = createOutfit();
    o.commands.newOutfit({ presets: ['tshirt', 'skirt'] });
    const png = encodePng(4, 4, new Uint8Array(4 * 4 * 3).fill(200));
    const out = await exportItems(specVrm, o.state.garments, { meta: META, body, thumbnails: { [o.state.garments[0].id]: png } });
    expect(out[0].item.entries.get('thumbnail.png')).toEqual(png);
    expect(out[0].findings).toEqual([]);
    expect(out[1].item.entries.has('thumbnail.png')).toBe(false);
  });
});

