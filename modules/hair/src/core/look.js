// The hair's look in the item (gap plan B12, PRD H2-27 and H2-11): a highlight and a rim light, carried by MToon so the
// game shows what the editor made. Challenge run 2's black bob (#1f1f1f) wore as one flat silhouette: lit, shade and root
// were all near-black (linear luminance 0.0006–0.0009 over the hair in Try On), and MToon multiplies its light into the
// colour, so no amount of light shows a black surface. MToon's matcap and parametric rim are added after the light
// (VRMC_materials_mtoon 1.0, "Rim Lighting"), so they show on any colour:
//   - the highlight is a matcap: a band of light on the surfaces facing a little upwards as seen, which on a head of hair
//     is a ring round its upper part, moving with the view as a shine does. A band baked along each lock (the texture's
//     V, root to tip) can't make a ring: on run 2's back strands one V lands anywhere from 44° to 90° down the head.
//   - the rim is MToon's parametric rim, along the outline.
//   - each group sets how bright both are, a grey as light as its own colour taken towards white, through
//     rimMultiplyTexture (an atlas laid out as the colour atlas is). Grey, not a tint of the colour: the studio's hair
//     colour (EDITS §3.2, vrmx-core's bake) repaints the base and shade textures and not this one, so a tint would keep
//     the old hair's hue after a recolour. A group holding a scalp cover carries neither (the crown, at the same place
//     in the texture as the cover, keeps both).
// A hairstyle-wide setting, `look: { shine, rim }` in the document; without it the item is written as before. Ours: the
// band's shape and the numbers are our own, measured on Spec in Try On. Plain maths, no three.js.

export const LOOK_DEFAULTS = Object.freeze({ shine: 0.5, rim: 0.5 });
export const LOOK_LIMITS = Object.freeze({ shine: [0, 1], rim: [0, 1] });

// the matcap's band: centred where the surface faces this far up as seen (the view-space normal's up component), this
// wide, with edges this soft and jagged, fading towards the sides of the view
const BAND = Object.freeze({ up: 0.5, half: 0.085, soft: 0.05, jag: 0.03, teeth: 9, side: 1.5 });
// the rim's shape (MToon's parametricRimFresnelPowerFactor and parametricRimLiftFactor), and how far the light dims it:
// at 1 a shaded side has no rim (MToon's default), at 0 it glows like an emission. A first shape (4, 0, 0.5) barely
// showed on run 2's bob in Try On; these outline it (measured, 2026-12-04). On light hair the rim lifts the shaded
// side too (white's darkest 5 % from 0.41 to 0.60; the highlight alone leaves it), with at most 1.3 % of it clipping
const RIM = Object.freeze({ power: 2, lift: 0.1, lightMix: 0.3 });
// how far a group's lightness is taken towards white for its highlight
const LIFT = 0.45;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, t) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };

/**
 * '#rrggbb' → its highlight's grey (sRGB, 0…1, the same in r, g and b): the colour's lightness taken LIFT of the way to
 * white, so black hair shines a mid grey and light hair nearly white.
 */
export function highlightOf(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const v = l + (1 - l) * LIFT;
  return [v, v, v];
}

/** A document's look with every value present, or null when it has none (an item written as before B12). */
export function lookOf(doc) {
  if (!doc?.look) return null;
  const k = (name) => { const [a, b] = LOOK_LIMITS[name]; const v = doc.look[name]; return typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : LOOK_DEFAULTS[name]; };
  return { shine: k('shine'), rim: k('rim') };
}

/**
 * The matcap (sRGB RGBA, `size` square): white where the band is, black elsewhere. Its rows run from surfaces facing
 * up as seen (row 0) to facing down, its columns from left to right, as MToon reads a matcap (three-vrm: v = 0.5 −
 * 0.5 × up). → { width, height, rgba }
 */
export function matcapPixels(size = 128) {
  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const up = 1 - (2 * (y + 0.5)) / size;
    for (let x = 0; x < size; x++) {
      const across = (2 * (x + 0.5)) / size - 1;
      const z2 = 1 - across * across - up * up;
      let a = 0;
      if (z2 > 0) {
        // the band's centre wanders up and down in teeth, so its edges are jagged
        const t = ((across + 1) / 2) * BAND.teeth, tooth = 1 - 2 * Math.abs(t - Math.floor(t) - 0.5) * 2;
        const d = Math.abs(up - (BAND.up + BAND.jag * tooth));
        a = (1 - smooth(BAND.half, BAND.half + BAND.soft, d)) * Math.pow(Math.max(0, 1 - across * across), BAND.side);
      }
      const v = Math.round(255 * clamp01(a));
      rgba.set([v, v, v, 255], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, rgba };
}

/** The MToon fields the look sets (all linear, as the extension reads them). */
export function lookMtoon(look) {
  return {
    matcapFactor: [look.shine, look.shine, look.shine],
    parametricRimColorFactor: [look.rim, look.rim, look.rim],
    parametricRimFresnelPowerFactor: RIM.power,
    parametricRimLiftFactor: RIM.lift,
    rimLightingMixFactor: RIM.lightMix,
  };
}

/**
 * What writeHairGlb needs to write the look: { matcap: { width, height, rgba }, mtoon: { …fields }, rimOf(group) →
 * [r, g, b] sRGB } for a document's look and its groups' colours (by group id), or null without a look. A group with a
 * scalp cover gets black: the cover is under the hair, so it carries no highlight or rim.
 */
export function lookForItem(doc) {
  const look = lookOf(doc);
  if (!look) return null;
  const colour = new Map((doc.groups || []).map((g) => [g.id, g.color || '#5a4036']));
  const covers = new Set((doc.scalps || []).map((k) => k.group));
  return { matcap: matcapPixels(), mtoon: lookMtoon(look), rimOf: (group) => (covers.has(group.id) ? [0, 0, 0] : highlightOf(colour.get(group.id) || '#5a4036')) };
}
