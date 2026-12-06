// What the stage puts on the eye materials for an eyes document's `default` state (VRMX-A §6.1, "Showing a state"): each
// target its layers paint, flattened with vrmx-core's one flattener; each target given finished (`baked`), as it is.
// Each target is flattened again only when its layers or the fills they use change (a colour drag flattens the iris
// alone), and each picture is decoded once.
import { flattenTarget, eyeTarget, appliesTo } from '@vrmxa-core/layers/index.js';
import { decodePng } from '@vrmxa-core/edit/png.js';

/**
 * @param {(path: string) => Uint8Array | null} read  a picture's PNG bytes by its path
 * → (doc) => { [material]: picture }, empty for no document (the stage then shows Spec's own textures)
 */
export function createEyeShow(read) {
  const decoded = new Map();
  const load = (path) => {
    if (!decoded.has(path)) {
      const bytes = read(path);
      if (!bytes) throw new Error(`picture not found: ${path}`);
      decoded.set(path, decodePng(bytes));
    }
    return decoded.get(path);
  };
  const flat = new Map(); // target → { key, picture }
  return function show(doc) {
    const out = {};
    const def = doc?.states?.find((s) => s.name === 'default');
    if (!def) return out;
    for (const [t, d] of Object.entries(doc.targets || {})) {
      if (!d.material) continue;
      const layers = (def.layers || []).filter((l) => appliesTo(l, t) && l.visible !== false);
      if (layers.length) {
        const fills = Object.fromEntries([...new Set(layers.map((l) => l.fill).filter((f) => typeof f === 'string'))].map((f) => [f, doc.fills?.[f]]));
        const key = JSON.stringify([eyeTarget(doc, t), layers, fills]);
        let hit = flat.get(t);
        if (hit?.key !== key) { hit = { key, picture: flattenTarget(eyeTarget(doc, t), layers, { name: t, fills: doc.fills, load }) }; flat.set(t, hit); }
        out[d.material] = hit.picture;
      } else if (typeof def.baked?.[t] === 'string') out[d.material] = load(def.baked[t]);
    }
    return out;
  };
}
