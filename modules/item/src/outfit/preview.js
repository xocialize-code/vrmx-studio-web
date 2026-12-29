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
// A garment that swings (vrmx-core outfit/swing.js) has bones of its own, and the stage makes them as the item's model
// has them, from the one rest pose both are made from (vrmx-core rigRest): a bone each under the body's, the ones that
// follow a leg turned each frame by the rule of VRMC_node_constraint's rotation constraint, the chains as three-vrm's
// spring joints with the legs' colliders. Its meshes are bound to a skeleton of the body's bones and its own. `step`
// moves them, once a frame after the body's own update. An apron or a robe over a dress or a skirt swings as that does
// (vrmx-core swingOf), as in the items an outfit is exported as.
//
//   createOutfitPreview({ model, body, material, pictures, spring }) → { update(garments) → { rebuilt, baked, ms }, built(id), baked(id),
//     linings(id), rig(id), hidden, step(dt), reset(),
//     dispose() }
//   model:    the stage's model (a three-vrm VRM or its scene), loaded from Spec
//   body:     vrmx-core outfitBody(spec), from the same file
//   material: (colours, texture?) → a three material (the stage's MToon class), colours as vrmx-core lookColours gives
//             them; with a baked part's texture, white with vrmx-core's BAKED_SHADE
//   pictures: () → { id: tile }, the pictures the looks may name as their pattern (the outfit's tiles()). A look whose
//             picture is not among them is drawn without it (the garment's findings say it is missing)
//   rough:    () → whether a picture is being dragged over a garment now: those with pictures on them are painted coarser
//             until it is let go
//   spring:   three-vrm's spring bone classes, { Manager, Joint, Collider, Capsule } (VRMSpringBoneManager,
//             VRMSpringBoneJoint, VRMSpringBoneCollider, VRMSpringBoneColliderShapeCapsule), for the garments that swing
//
// Which three mesh is the body: the one the stage marks as the body's file primitive (userData.piece, "mesh/primitive").
// The garments' joints index that skin's joints, which three keeps in the file's order (the stage never combines
// skeletons), so a garment binds to the body's skeleton as it is. The stage drops unused vertices
// (VRMUtils.removeUnnecessaryVertices), which renumbers them but keeps the triangles in order, so covered skin is
// hidden by triangle: one the file's index makes of three covered vertices is left out.
import * as THREE from 'three';
import { makeGarment, rigRest, swingOf, lookColours, underOf, wornOver, buildOrder, needsBake, bakesAny, picturesIn, partLooks, bakePart, coveredWith, liningLook, BAKED_SHADE, hasLining, liningOf, liningColours, BAND_NAMES, HANG_NAMES } from '@vrmxa-core/outfit/index.js';
import { lookHeld } from './pictures.js';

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
// the shape the bake depends on: the garment's own, not the cloth under it; nor its swing, which moves no vertex at
// rest (it changes what the cloth hangs from, not where it is or its uvs)
const ownSig = (r, under) => { const { swing: _swing, ...values } = r.values || {}; return JSON.stringify([r.family, r.style, values, under]); };
// a garment's shape: its own values, the flare it clears, what is built under it (each inner garment's build count)
// and the swing it is built with (its own, or the dress's or skirt's it is worn over)
const shapeSig = (r, under, inner, swing) => JSON.stringify([r.family, r.style, r.values, under, inner, swing ?? null, r.place ?? null]);

/**
 * A garment's own bones on a body's skeleton (vrmx-core rigRest says where each stands at rest; the item's model is
 * written from the same). bodyMesh: the three mesh of the body, bound to the skeleton the garment's joints index;
 * body: vrmx-core outfitBody's; rig: makeGarment's; spring: three-vrm's classes ({ Manager, Joint, Collider, Capsule }).
 * → { skeleton (the body's bones, then the rig's), bones, rest (rigRest's), follows: [{ bone, source, weight }], manager,
 *     colliders, step(dt), reset(), dispose() }
 *
 * Rest is read from the skeleton's bind, never from the pose the body is in: a garment is built again at every move of
 * a slider, and the body may be mid-stride. The bones are made at rest under whatever the body is doing, the ones that
 * follow a leg are turned to where that leg is, and the springs start from there with no speed.
 */
export function rigOn(bodyMesh, body, rig, spring) {
  if (!spring) throw new Error('the stage was given no spring bones to hang a swinging garment from');
  const sk = bodyMesh.skeleton;
  const indexOf = (human) => { const j = body.boneIndexOfHuman[human]; if (j == null || !sk.bones[j]) throw new Error(`the body on the stage has no ${human} bone`); return j; };
  const restOf = (j) => new THREE.Matrix4().copy(sk.boneInverses[j]).invert();
  const rest = rigRest(rig, (human) => restOf(indexOf(human)).toArray());
  const bones = rest.bones.map((b) => {
    const o = new THREE.Bone();
    o.name = b.name;
    o.position.fromArray(b.translation);
    if (b.rotation) o.quaternion.fromArray(b.rotation);
    return o;
  });
  const roots = [];
  rest.bones.forEach((b, i) => {
    if (typeof b.parent === 'string') { sk.bones[indexOf(b.parent)].add(bones[i]); roots.push(bones[i]); } else bones[b.parent].add(bones[i]);
  });
  const skeleton = new THREE.Skeleton([...sk.bones, ...bones], [...sk.boneInverses, ...rest.bones.map((b) => new THREE.Matrix4().fromArray(b.world).invert())]);
  // the nodes that follow a leg. VRMC_node_constraint, rotation: the node is turned from its own rest by `weight` of
  // its source's turn from its rest, both under their own parents. The source's rest is its bind's.
  const restTurn = (j) => {
    const m = restOf(j), p = sk.bones.indexOf(sk.bones[j].parent);
    if (p >= 0) m.premultiply(sk.boneInverses[p]);
    return new THREE.Quaternion().setFromRotationMatrix(m);
  };
  const follows = [];
  rest.bones.forEach((b, i) => {
    if (!b.follow) return;
    const j = indexOf(b.follow.bone);
    follows.push({ bone: bones[i], source: sk.bones[j], weight: b.follow.weight, rest: bones[i].quaternion.clone(), undo: restTurn(j).invert() });
  });
  const turn = new THREE.Quaternion();
  const follow = () => {
    for (const f of follows) {
      turn.copy(f.undo).multiply(f.source.quaternion).premultiply(f.rest);
      f.bone.quaternion.copy(f.rest).slerp(turn, f.weight);
    }
  };
  // the chains, as three-vrm's loader makes them from an item's model: a joint for each bone of a spring and the one
  // under it, with the upper one's values, meeting the legs' colliders
  const colliders = rest.colliders.map((c) => {
    const o = new spring.Collider(new spring.Capsule({ offset: new THREE.Vector3().fromArray(c.offset), tail: new THREE.Vector3().fromArray(c.tail), radius: c.radius }));
    sk.bones[indexOf(c.bone)].add(o);
    return o;
  });
  // (a robe's chains meet some of them only: `meets`)
  const groups = new Map(), groupOf = (meets) => {
    const key = meets?.join() ?? 'all';
    if (!groups.has(key)) groups.set(key, { name: 'legs', colliders: meets ? meets.map((i) => colliders[i]) : colliders });
    return groups.get(key);
  };
  const manager = new spring.Manager();
  for (const sp of rest.springs) for (let k = 1; k < sp.joints.length; k++) {
    const a = sp.joints[k - 1];
    manager.addJoint(new spring.Joint(bones[a.bone], bones[sp.joints[k].bone], {
      hitRadius: a.hitRadius, dragForce: a.dragForce, gravityPower: a.gravityPower, stiffness: a.stiffness, gravityDir: new THREE.Vector3().fromArray(a.gravityDir),
    }, sp.colliders ? [groupOf(sp.meets)] : []));
  }
  const settle = () => { follow(); sk.bones[indexOf('hips')].updateWorldMatrix(true, true); };
  settle();
  manager.setInitState();
  return {
    skeleton, bones, rest, follows, manager, colliders,
    step(dt) { follow(); manager.update(dt); },
    /** The chains back where they hang at rest under the body as it is now, with no speed. */
    reset() { settle(); manager.reset(); },
    dispose() {
      for (const o of roots) o.removeFromParent();
      for (const o of colliders) o.removeFromParent();
      skeleton.dispose();
    },
  };
}

/** How fine a texel is while a picture is dragged over a garment, in metres: a quarter of the texels, four times as fast. */
const ROUGH_TEXEL = 0.0018;

export function createOutfitPreview({ model, body, material, pictures = () => ({}), spring, rough = () => false }) {
  const bodyMesh = bodyMeshOf(model, body);
  if (!bodyMesh) throw new Error('the stage has no body mesh to dress (the model is not the one the body was read from)');
  // three's index, triangle for triangle the file's, renumbered: kept to hide covered skin and to show it again
  const threeIndex = bodyMesh.geometry.index.array.slice();
  if (threeIndex.length !== body.index.length) throw new Error(`the body on the stage has ${threeIndex.length / 3} triangles, the file ${body.index.length / 3}`);
  const parent = bodyMesh.parent;
  const shown = new Map(); // id → { shape, look, built, meshes, paint, build, rig }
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
    entry.rig?.dispose();
  }
  // the lining: a mesh a part behind its cloth, the same vertices facing in (vrmx-core liningOf), or none
  function line(entry) {
    unline(entry);
    if (!entry.paint.lining) return;
    entry.linings = entry.built.parts.map((part, k) => {
      const l = liningOf(part);
      return place(new THREE.SkinnedMesh(geometryOf({ ...part, normal: l.normal, index: l.index }, entry.paint.uvs[k]), entry.paint.linings[k] || entry.paint.lining), `outfit:${entry.id}:${part.name}:lining`, part.name, entry.rig?.skeleton);
    });
  }
  // (`skeleton`: the body's, or a swinging garment's: the body's bones and its own)
  function place(m, name, partName, skeleton = bodyMesh.skeleton) {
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
    m.bind(skeleton, bodyMesh.bindMatrix);
    return m;
  }
  // a garment's materials, one a part, each from the part's own look (vrmx-core partLooks: a collar or cuffs may have
  // a colour of their own): a flat one shared by the parts of its colour, or the part's baked texture with the uvs it
  // was baked for. `key` says what they were made from; a rebuild that only moved the garment out over new cloth
  // keeps them
  function paintOf(recipe, built, key) {
    // (a picture the outfit doesn't hold: the cloth without it)
    const tiles = pictures(), look = lookHeld(recipe.look, tiles), coarse = rough();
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
      const b = bakePart(part, own, { pictures: tiles, ...(coarse && own.placed ? { texel: ROUGH_TEXEL } : {}) }), t = bakedTexture(b);
      textures.push(t); materials.push(sided(material(painted, t))); uvs.push(b.uv); ms += b.ms;
      const inside = lined && b.alpha ? liningLook(own) : null;
      if (inside) {
        const lb = bakePart(part, inside, { pictures: tiles }), lt = bakedTexture(lb);
        textures.push(lt); linings[k] = sided(material(painted, lt)); ms += lb.ms;
      }
    });
    return { key, baked: textures.length > 0, materials, lining, linings, textures, uvs, ...(textures.length ? { ms } : {}) };
  }

  function meshesOf(built, paint, name, skeleton) {
    return built.parts.map((part, k) => place(new THREE.SkinnedMesh(geometryOf(part, paint.uvs[k]), paint.materials[k]), `outfit:${name}:${part.name}`, part.name, skeleton));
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
    /** Where a garment is on the stage, as she stands now: { min, max } in metres, or null. */
    boxOf(id) {
      const e = shown.get(id), b = new THREE.Box3();
      if (!e) return null;
      for (const m of e.meshes) b.expandByObject(m, true);
      return b.isEmpty() ? null : { min: b.min.toArray(), max: b.max.toArray() };
    },
    /** A swinging garment's own bones on the stage (rigOn's), or null. */
    rig(id) { return shown.get(id)?.rig ?? null; },
    /** Moves the swinging garments' own bones: once a frame, after the body's own update and before the frame is drawn. */
    step(dt) { for (const e of shown.values()) e.rig?.step(dt); },
    /** The swinging garments' chains back at rest under the body as it is now (after a pose set at once). */
    reset() { for (const e of shown.values()) e.rig?.reset(); },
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
      const unders = underOf(recipes), over = wornOver(recipes), swings = swingOf(recipes);
      const held = pictures();
      for (const i of buildOrder(recipes)) {
        const g = garments[i];
        const inner = over[i].map((j) => `${garments[j].id}:${shown.get(garments[j].id).build}`);
        // (with whether its picture is held: one chosen again under the same id repaints)
        const pics = picturesIn(g.recipe.look);
        const shape = shapeSig(g.recipe, unders[i], inner, swings[i]), look = lookSig(g.recipe) + pics.map((p) => (held[p.id] ? '+' : '-')).join('') + (rough() && g.recipe.look?.placed?.length ? '~' : '');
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
        const built = makeGarment(body, g.recipe, { under: unders[i], inner: over[i].map((j) => shown.get(garments[j].id).built), swing: swings[i] });
        // moved over new cloth only: the same rest shape and uvs, so the same paint
        const keep = e && e.paint.key === paintKey && e.paint.uvs.length === built.parts.length;
        const paint = keep ? e.paint : paintOf(g.recipe, built, paintKey);
        if (e) { for (const m of e.meshes) { m.removeFromParent(); m.geometry.dispose(); } unline(e); if (!keep) unpaint(e.paint); e.rig?.dispose(); }
        if (!keep && paint.baked) baked++;
        const rig = built.rig ? rigOn(bodyMesh, body, built.rig, spring) : null;
        e = { id: g.id, shape, look, lace: JSON.parse(laceSig(g.recipe)), built, paint, rig, meshes: meshesOf(built, paint, g.id, rig?.skeleton), linings: [], build: ++builds };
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
