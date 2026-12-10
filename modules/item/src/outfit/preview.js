// The outfit on the stage: each garment built by vrmx-core's makeGarment and drawn as skinned meshes on Spec's own
// skeleton, so it moves with the body exactly as the exported item will (the item is the same parts on the same joints,
// vrmx-core outfit/item.js). The skin each garment covers is hidden while it is worn. Garments are built in their
// layers' order (vrmx-core outfit/layers.js), each outer one clearing the cloth it is worn over, so a garment is built
// again when it changes or when anything under it does. Live: a rebuild takes 30–160 ms, so a slider redraws as it
// moves. A look with a pattern, or trim of another colour, is baked into a texture per part (vrmx-core outfit/bake.js,
// the same pixels the item gets): on a change of look or of the garment's own shape, never when only the cloth under it
// moved it (its rest shape and uvs don't change then), 2–46 ms a garment. A lined look draws the cloth one-sided and
// its inside as a second mesh a part in the lining colour (vrmx-core liningOf), as the item's lining primitive.
// A lace edge is painted with its holes cut out (the bake's alpha): the skin under it is shown again (vrmx-core
// coveredWith), and a lined part's lining has the same holes (liningLook), as the item's.
//
//   createOutfitPreview({ model, body, material, pictures }) → { update(garments) → { rebuilt, baked, ms }, built(id), baked(id),
//     linings(id), hidden,
//     dispose() }
//   model:    the stage's model (a three-vrm VRM or its scene), loaded from Spec
//   body:     vrmx-core outfitBody(spec), from the same file
//   material: (colours, texture?) → a three material (the stage's MToon class), colours as vrmx-core lookColours gives
//             them; with a baked part's texture, white with vrmx-core's BAKED_SHADE
//   pictures: () → { id: tile }, the pictures the looks may name as their pattern (the outfit's tiles()). A look whose
//             picture is not among them is drawn without it (the garment's findings say it is missing)
//
// Which three mesh is the body: the one the stage marks as the body's file primitive (userData.piece, "mesh/primitive").
// The garments' joints index that skin's joints, which three keeps in the file's order (the stage never combines
// skeletons), so a garment binds to the body's skeleton as it is. The stage drops unused vertices
// (VRMUtils.removeUnnecessaryVertices), which renumbers them but keeps the triangles in order, so covered skin is
// hidden by triangle: one the file's index makes of three covered vertices is left out.
import * as THREE from 'three';
import { makeGarment, lookColours, underOf, wornOver, buildOrder, needsBake, bakesAny, pictureOf, partLooks, bakePart, coveredWith, liningLook, BAKED_SHADE, hasLining, liningOf, liningColours, BAND_NAMES, HANG_NAMES } from '@vrmxa-core/outfit/index.js';

/** The three mesh drawing the body's primitive, or null. */
export function bodyMeshOf(model, body) {
  const root = model?.scene || model;
  const piece = `${body.mesh}/${body.primitive}`;
  let found = null;
  root?.traverse((o) => { if (!found && o.isSkinnedMesh && o.userData.piece === piece) found = o; });
  return found;
}

/**
 * The body's triangles left showing once `covered` (one flag per file vertex) is hidden. `fileIndex` is the file's
 * index, which says which triangles are covered; `drawn` is the index drawn (the same triangles, maybe renumbered), from
 * which the kept ones are copied. → a new index
 */
export function shownTriangles(fileIndex, covered, drawn = fileIndex) {
  if (!covered) return drawn.slice();
  const out = new Uint32Array(drawn.length);
  let n = 0;
  for (let t = 0; t < fileIndex.length; t += 3) {
    if (covered[fileIndex[t]] && covered[fileIndex[t + 1]] && covered[fileIndex[t + 2]]) continue;
    out[n++] = drawn[t]; out[n++] = drawn[t + 1]; out[n++] = drawn[t + 2];
  }
  return out.slice(0, n);
}

/**
 * A baked part as a three texture: RGB widened to RGBA, sRGB, rows as the item's PNG (uv v down, no flip). A part
 * with holes painted in it (a lace edge) keeps its alpha, and says so (`userData.cutOut`): its material cuts them out.
 */
export function bakedTexture(b) {
  const n = b.width * b.height, rgba = new Uint8Array(n * 4), al = b.alpha || null;
  for (let i = 0; i < n; i++) { rgba[4 * i] = b.rgb[3 * i]; rgba[4 * i + 1] = b.rgb[3 * i + 1]; rgba[4 * i + 2] = b.rgb[3 * i + 2]; rgba[4 * i + 3] = al ? al[i] : 255; }
  const t = new THREE.DataTexture(rgba, b.width, b.height, THREE.RGBAFormat);
  if (al) t.userData.cutOut = true;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

function geometryOf(part, uv = part.uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(part.joints, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(part.weights, 4));
  g.setIndex(new THREE.BufferAttribute(part.index, 1));
  g.computeBoundingSphere();
  return g;
}

// what a garment's paint depends on: the whole look when any of its parts is painted (its cloth, or a collar, cuffs,
// a hood, a frill or a petticoat with a look of its own), else its flat colours
const FLAT_COLOURS = ['base', ...BAND_NAMES, 'hood', ...HANG_NAMES, 'lining'];
const lookSig = (r) => (bakesAny(r) ? JSON.stringify([r.look]) : JSON.stringify([...FLAT_COLOURS.map((k) => r.look?.colors?.[k]), r.look?.shading]));
// a garment's lace edge, which says what skin shows through it (null: none)
const laceSig = (r) => JSON.stringify(r.look?.lace?.at?.length ? r.look.lace : null);
// the shape the bake depends on: the garment's own, not the cloth under it
const ownSig = (r, under) => JSON.stringify([r.family, r.style, r.values, under]);
// a garment's shape: its own values, the flare it clears and what is built under it (each inner garment's build count)
const shapeSig = (r, under, inner) => JSON.stringify([r.family, r.style, r.values, under, inner]);

export function createOutfitPreview({ model, body, material, pictures = () => ({}) }) {
  const bodyMesh = bodyMeshOf(model, body);
  if (!bodyMesh) throw new Error('the stage has no body mesh to dress (the model is not the one the body was read from)');
  // three's index, triangle for triangle the file's, renumbered: kept to hide covered skin and to show it again
  const threeIndex = bodyMesh.geometry.index.array.slice();
  if (threeIndex.length !== body.index.length) throw new Error(`the body on the stage has ${threeIndex.length / 3} triangles, the file ${body.index.length / 3}`);
  const parent = bodyMesh.parent;
  const shown = new Map(); // id → { shape, look, built, meshes, paint, build }
  let builds = 0; // counts every build: an inner garment's count in an outer one's shape rebuilds it when the inner one changes
  let hidden = 0;

  function unpaint(paint) {
    for (const m of new Set(paint.materials)) m.dispose();
    paint.lining?.dispose();
    for (const m of paint.linings) m?.dispose();
    for (const t of paint.textures) t.dispose();
  }
  function unline(entry) {
    for (const m of entry.linings || []) { m.removeFromParent(); m.geometry.dispose(); }
    entry.linings = [];
  }
  function drop(entry) {
    for (const m of entry.meshes) { m.removeFromParent(); m.geometry.dispose(); }
    unline(entry);
    unpaint(entry.paint);
  }
  // the lining: a mesh a part behind its cloth, the same vertices facing in (vrmx-core liningOf), or none
  function line(entry) {
    unline(entry);
    if (!entry.paint.lining) return;
    entry.linings = entry.built.parts.map((part, k) => {
      const l = liningOf(part);
      return place(new THREE.SkinnedMesh(geometryOf({ ...part, normal: l.normal, index: l.index }, entry.paint.uvs[k]), entry.paint.linings[k] || entry.paint.lining), `outfit:${entry.id}:${part.name}:lining`, part.name);
    });
  }
  function place(m, name, partName) {
    m.name = name;
    m.position.copy(bodyMesh.position);
    m.quaternion.copy(bodyMesh.quaternion);
    m.scale.copy(bodyMesh.scale);
    m.frustumCulled = false; // skinned bounds lag the pose, as the stage's own meshes
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.outfitPart = partName;
    parent.add(m);
    m.updateMatrixWorld(true);
    m.bind(bodyMesh.skeleton, bodyMesh.bindMatrix);
    return m;
  }
  // a garment's materials, one a part, each from the part's own look (vrmx-core partLooks: a collar or cuffs may have
  // a colour of their own): a flat one shared by the parts of its colour, or the part's baked texture with the uvs it
  // was baked for. `key` says what they were made from; a rebuild that only moved the garment out over new cloth
  // keeps them
  function paintOf(recipe, built, key) {
    // (a picture the outfit doesn't hold: the cloth without it)
    const tiles = pictures(), pic = pictureOf(recipe);
    const look = pic && !tiles[pic] ? { ...recipe.look, pattern: { ...recipe.look.pattern, type: 'none' } } : recipe.look;
    if (look !== recipe.look) recipe = { ...recipe, look };
    const lined = hasLining(look);
    // a lined cloth is drawn one-sided, its lining facing in behind it
    const sided = (m) => { if (lined) { m.side = THREE.FrontSide; m.needsUpdate = true; } return m; };
    const lining = lined ? sided(material(liningColours(recipe))) : null;
    const { toony } = lookColours(recipe);
    const painted = { base: [1, 1, 1], shade: [...BAKED_SHADE], toony };
    // linings: a part's own lining where its cloth is cut out (a lace edge), with the same holes; else the one above
    const flats = new Map(), textures = [], materials = [], uvs = [], linings = [];
    let ms = 0;
    partLooks(look, built.parts).forEach((own, k) => {
      const part = built.parts[k];
      linings.push(null);
      if (!needsBake(own)) {
        const colour = (own?.colors?.base || '').toLowerCase();
        if (!flats.has(colour)) flats.set(colour, sided(material(lookColours({ ...recipe, look: own }))));
        materials.push(flats.get(colour)); uvs.push(part.uv);
        return;
      }
      const b = bakePart(part, own, { pictures: tiles }), t = bakedTexture(b);
      textures.push(t); materials.push(sided(material(painted, t))); uvs.push(b.uv); ms += b.ms;
      const inside = lined && b.alpha ? liningLook(own) : null;
      if (inside) {
        const lb = bakePart(part, inside, { pictures: tiles }), lt = bakedTexture(lb);
        textures.push(lt); linings[k] = sided(material(painted, lt)); ms += lb.ms;
      }
    });
    return { key, baked: textures.length > 0, materials, lining, linings, textures, uvs, ...(textures.length ? { ms } : {}) };
  }

  function meshesOf(built, paint, name) {
    return built.parts.map((part, k) => place(new THREE.SkinnedMesh(geometryOf(part, paint.uvs[k]), paint.materials[k]), `outfit:${name}:${part.name}`, part.name));
  }

  function hide() {
    let covered = null;
    for (const e of shown.values()) {
      if (!e.built.covered) continue;
      covered = covered || new Uint8Array(body.count);
      // (less the skin that shows through a lace edge)
      const c = coveredWith(e.built, { lace: e.lace });
      for (let i = 0; i < c.length; i++) if (c[i]) covered[i] = 1;
    }
    const out = shownTriangles(body.index, covered, threeIndex);
    hidden = (threeIndex.length - out.length) / 3;
    bodyMesh.geometry.setIndex(new THREE.BufferAttribute(out, 1));
  }

  return {
    get bodyMesh() { return bodyMesh; },
    /** Triangles of skin hidden under the garments. */
    get hidden() { return hidden; },
    /** What a garment was built as (makeGarment's result), or null. */
    built(id) { return shown.get(id)?.built ?? null; },
    /** Whether a garment is drawn from baked textures. */
    baked(id) { return !!shown.get(id)?.paint.baked; },
    /** The meshes drawing a garment's lining (none when it has none). */
    linings(id) { return shown.get(id)?.linings ?? []; },
    /** The meshes drawing a garment. */
    meshes(id) { return shown.get(id)?.meshes ?? []; },
    /**
     * Shows these garments ([{ id, recipe }], in the outfit's order): builds, in layer order, what changed shape or has
     * changed cloth under it, repaints what changed its look, drops what is gone. → { rebuilt: [ids], baked (garments
     * baked again), ms }
     */
    update(garments) {
      const t0 = performance.now();
      const rebuilt = [];
      let baked = 0;
      const ids = new Set(garments.map((g) => g.id));
      let dropped = false, relaced = false;
      for (const [id, e] of shown) if (!ids.has(id)) { drop(e); shown.delete(id); dropped = true; }
      const recipes = garments.map((g) => g.recipe);
      const unders = underOf(recipes), over = wornOver(recipes);
      const held = pictures();
      for (const i of buildOrder(recipes)) {
        const g = garments[i];
        const inner = over[i].map((j) => `${garments[j].id}:${shown.get(garments[j].id).build}`);
        // (with whether its picture is held: one chosen again under the same id repaints)
        const pic = pictureOf(g.recipe);
        const shape = shapeSig(g.recipe, unders[i], inner), look = lookSig(g.recipe) + (pic ? (held[pic] ? '+' : '-') : '');
        const paintKey = `${ownSig(g.recipe, unders[i])}|${look}`;
        let e = shown.get(g.id);
        if (e && e.shape === shape && e.look === look) continue;
        if (e && e.shape === shape) { // only the look changed: new materials on the same meshes
          const paint = paintOf(g.recipe, e.built, paintKey);
          e.meshes.forEach((m, k) => {
            m.material = paint.materials[k];
            if (paint.uvs[k] !== m.geometry.getAttribute('uv')?.array) m.geometry.setAttribute('uv', new THREE.BufferAttribute(paint.uvs[k], 2));
          });
          unpaint(e.paint);
          e.paint = paint; e.look = look;
          // a lace edge shows the skin under it: hidden again when the lace changes
          const lace = laceSig(g.recipe);
          if (lace !== JSON.stringify(e.lace)) { e.lace = JSON.parse(lace); relaced = true; }
          line(e);
          baked += paint.baked ? 1 : 0;
          continue;
        }
        const built = makeGarment(body, g.recipe, { under: unders[i], inner: over[i].map((j) => shown.get(garments[j].id).built) });
        // moved over new cloth only: the same rest shape and uvs, so the same paint
        const keep = e && e.paint.key === paintKey && e.paint.uvs.length === built.parts.length;
        const paint = keep ? e.paint : paintOf(g.recipe, built, paintKey);
        if (e) { for (const m of e.meshes) { m.removeFromParent(); m.geometry.dispose(); } unline(e); if (!keep) unpaint(e.paint); }
        if (!keep && paint.baked) baked++;
        e = { id: g.id, shape, look, lace: JSON.parse(laceSig(g.recipe)), built, paint, meshes: meshesOf(built, paint, g.id), linings: [], build: ++builds };
        line(e);
        shown.set(g.id, e);
        rebuilt.push(g.id);
      }
      if (rebuilt.length || dropped || relaced) hide();
      return { rebuilt, baked, ms: +(performance.now() - t0).toFixed(1) };
    },
    dispose() {
      for (const e of shown.values()) drop(e);
      shown.clear();
      bodyMesh.geometry.setIndex(new THREE.BufferAttribute(threeIndex, 1));
    },
  };
}
