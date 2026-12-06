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
//
// The outline (gap plan B22): MToon's own, a copy of the hair pushed out along its normals by `outline` metres and drawn
// from behind, so a dark line shows wherever the hair turns away: its silhouette, and over the face or other hair
// where a closed lock (a profile lock, a strand) lies in front. An open sheet (a wall between curves, a flat lock, the
// crown) has no back to show, so it gets a line only where it curves away from the view (the outer silhouette, an edge
// seen side-on), not along edges seen flat (B22 measured where). In world units, as wide as Spec's own line (0.8 mm, its face and body). Its colour is the hair's own
// lit colour times `outlineTone` (outlineLightingMixFactor 1), so each group's line is a darker shade of it, follows the
// studio's recolour, and darkens in shade with it. Present in a new document; a document whose look has no `outline`
// (every one saved before B22) is written without it, and changing its highlight doesn't add one.
//
// The shadow line (gap plan B23): where the shade starts and how hard its edge is, MToon's shadingShiftFactor and
// shadingToonyFactor. MToon shades a pixel by linearstep(−(1 − toony), 1 − toony, N·L + shift): a negative shift takes
// the shade further round towards the light, a toony nearer 1 narrows the edge (at 1 it would divide by nothing, so it
// stops at 0.98). Written only when the look has them; without them MToon's own 0 and 0.9 hold, which already sit with
// Spec's body (−0.05, 0.95) to within a few percent of the hair in shade (B23 measured), so a new document starts
// without them too.
//
// Strand lines (PRD H2-11): darker lines along the locks, in the colour and shade textures (hair-locks' strandColumns):
// `strandLines` lines across each lock (0 or absent: none, and the item is written as before), `strandDepth` how dark.
// In the texture, so the studio's recolour keeps them (it blends the colour onto the textures by overlay, EDITS §3.2),
// and every app that shows MToon shows them. A lock's U runs across it (a wall lock's whole width, a flat lock's
// width) or round it (a profile lock, folded there so its seam doesn't squeeze every line into one strip, rig.js), so
// a wide lock's lines are further apart than a thin one's, as its clumps are.
//
// Edge lines (gap plan B24): `edgeLines: true` adds a hem along the free edges of open sheets (rig.js, hem.js), a bead
// too thin to see that the outline then lines, so a fringe of walls seen flat gets its line along the tips. Kept only
// with the outline on (alone it would add triangles and show nothing); without it the item is written as before.
//
// The line's thickness (PRD H2-27, "silhouette and overlap thickness"): MToon's outline is drawn the same width
// everywhere, but its outlineWidthMultiplyTexture scales it, read through the item's own UVs in the vertex shader
// (three-vrm, WebGL and WebGPU, the green channel). Those UVs are the colour atlas's: a band per group, V running
// along each lock from the root (0) to the tip (1). So the line can thin towards the tips (`outlineTip`, the share left
// at the tip) and be lighter for a whole group (`group.line`, at most 1): a fringe or accents that lie over the face and
// other hair, against the outer layers that make the silhouette. Not per lock, and not per view: MToon can't tell a
// silhouette from an overlap as the view turns, so this stands in for it. Written only when it thins something; the
// outline's width stays the widest line.

export const LOOK_DEFAULTS = Object.freeze({ shine: 0.5, rim: 0.5 });
export const LOOK_LIMITS = Object.freeze({ shine: [0, 1], rim: [0, 1], outline: [0, 0.003], outlineTone: [0, 0.5], shadeShift: [-1, 1], shadeToony: [0, 0.98], strandLines: [0, 12], strandDepth: [0, 0.6], outlineTip: [0.1, 1] });
/** A group's line weight (group.line): a share of the outline's width, lighter only. */
export const LINE_LIMITS = Object.freeze([0.25, 1]);
// the line keeps its full width over the first share of each lock, and thins from there to the tip
export const LINE_TAPER = Object.freeze({ from: 0.3, tip: 0.4 });
// the outline in a new hairstyle: Spec's width; a tone of 0.1 left the line darker than what it covers (hair or face)
// in 94–100 % of its pixels on run 2's black bob and 99 % on the sample's brown, where 0.25 let the rim light lift it
// above black hair in up to 13 % (MToon adds the rim and highlight into the colour the line is made from); measured
// 2026-12-05
export const OUTLINE_DEFAULTS = Object.freeze({ outline: 0.0008, outlineTone: 0.1 });
// the shadow line when one is set: MToon's own defaults, so setting one changes nothing until it's moved
export const SHADE_DEFAULTS = Object.freeze({ shadeShift: 0, shadeToony: 0.9 });
// strand lines when turned on (H2-11): five lines across each lock, each taking the colour down to 75–84 %
export const STRAND_DEFAULTS = Object.freeze({ strandLines: 5, strandDepth: 0.25 });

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

/**
 * A document's look with every value present, or null when it has none (an item written as before B12). The outline is
 * there only when the document has one wider than nothing (B22); its tone filled in from OUTLINE_DEFAULTS. The shadow
 * line only when the look has either of its values (B23), the other filled in from SHADE_DEFAULTS. Edge lines (B24) only
 * when set and with the outline. Strand lines (H2-11) only with one line or more, the depth filled in from STRAND_DEFAULTS.
 */
export function lookOf(doc) {
  if (!doc?.look) return null;
  const DEF = { ...LOOK_DEFAULTS, ...OUTLINE_DEFAULTS, ...SHADE_DEFAULTS, ...STRAND_DEFAULTS };
  const has = (name) => typeof doc.look[name] === 'number' && Number.isFinite(doc.look[name]);
  const k = (name) => { const [a, b] = LOOK_LIMITS[name]; const v = doc.look[name]; return typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : DEF[name]; };
  const out = { shine: k('shine'), rim: k('rim') };
  const w = doc.look.outline;
  if (typeof w === 'number' && Number.isFinite(w) && w > 0) Object.assign(out, { outline: k('outline'), outlineTone: k('outlineTone') });
  if (has('shadeShift') || has('shadeToony')) Object.assign(out, { shadeShift: k('shadeShift'), shadeToony: k('shadeToony') });
  if (out.outline && doc.look.edgeLines === true) out.edgeLines = true;
  if (out.outline && has('outlineTip') && k('outlineTip') < 1) out.outlineTip = k('outlineTip');
  if (has('strandLines') && doc.look.strandLines >= 1) Object.assign(out, { strandLines: Math.round(k('strandLines')), strandDepth: k('strandDepth') });
  return out;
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

/** A group's line weight, 1 when it has none of its own. */
export const groupLine = (g) => (typeof g?.line === 'number' && Number.isFinite(g.line) ? Math.min(LINE_LIMITS[1], Math.max(LINE_LIMITS[0], g.line)) : 1);

/** The line's share along a lock (t: 0 root, 1 tip) for a share `tip` left at the tip: full to LINE_TAPER.from, then straight down. */
export const lineAlong = (tip = 1) => (t) => (t <= LINE_TAPER.from ? 1 : 1 - (1 - tip) * ((t - LINE_TAPER.from) / (1 - LINE_TAPER.from)));

/** The MToon fields the look sets (all linear, as the extension reads them). */
export function lookMtoon(look) {
  return {
    matcapFactor: [look.shine, look.shine, look.shine],
    parametricRimColorFactor: [look.rim, look.rim, look.rim],
    parametricRimFresnelPowerFactor: RIM.power,
    parametricRimLiftFactor: RIM.lift,
    rimLightingMixFactor: RIM.lightMix,
    ...(look.outline > 0 ? {
      outlineWidthMode: 'worldCoordinates',
      outlineWidthFactor: look.outline,
      outlineColorFactor: [look.outlineTone, look.outlineTone, look.outlineTone],
      outlineLightingMixFactor: 1,
    } : {}),
    ...('shadeShift' in look ? { shadingShiftFactor: look.shadeShift, shadingToonyFactor: look.shadeToony } : {}),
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
  // the line's thickness, only when the outline is on and something thins it
  const weight = new Map((doc.groups || []).map((g) => [g.id, groupLine(g)]));
  const lineWidth = look.outline && (look.outlineTip || [...weight.values()].some((w) => w < 1))
    ? { of: (group) => weight.get(group.id) ?? 1, along: lineAlong(look.outlineTip ?? 1) } : null;
  return {
    matcap: matcapPixels(), mtoon: lookMtoon(look), rimOf: (group) => (covers.has(group.id) ? [0, 0, 0] : highlightOf(colour.get(group.id) || '#5a4036')),
    ...(look.strandLines ? { strands: { lines: look.strandLines, depth: look.strandDepth } } : {}),
    ...(lineWidth ? { lineWidth } : {}),
  };
}
