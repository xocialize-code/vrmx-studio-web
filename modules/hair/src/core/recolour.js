// One colour for a whole hairstyle (the Avatar Editor's simple recolour, phase 1 plan §5; the hair presets' colours).
// The hair's main colour is its groups' base colours averaged in Lab, each weighed by its locks. Recolouring moves every
// group's colours (base, root, shade) by the Lab difference from that main colour to the chosen one, as VRMX-A's
// `adjust` `tone` moves a texture's: a darker back or lighter tips stay darker or lighter, and the main colour lands on
// the one chosen. Accessories keep their own colours.
import { toLab, fromLab } from '@vrmxa-core/layers/flatten.js';

const KEYS = ['color', 'root', 'shade'];

/** #rrggbb → [r, g, b] in 0 … 1; null for anything else. */
export function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}
/** [r, g, b] in 0 … 1 → #rrggbb. */
export const rgbHex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;

/** The hair's main colour (#rrggbb), or null when it has no group with a colour. */
export function hairColourOf(doc) {
  const counts = new Map();
  for (const c of doc?.curves || []) counts.set(c.group, (counts.get(c.group) || 0) + 1);
  let w = 0;
  const sum = [0, 0, 0];
  for (const g of doc?.groups || []) {
    const rgb = hexRgb(g.color);
    if (!rgb) continue;
    const k = counts.get(g.id) || 0;
    if (!k && counts.size) continue;
    const lab = toLab(...rgb);
    const n = k || 1;
    for (let i = 0; i < 3; i++) sum[i] += lab[i] * n;
    w += n;
  }
  return w ? rgbHex(fromLab(sum[0] / w, sum[1] / w, sum[2] / w)) : null;
}

/** A copy of the document in one colour: every group's colours moved by the Lab difference to `hex` (#rrggbb). */
export function recolourDocument(doc, hex) {
  const to = hexRgb(hex);
  const from = hexRgb(hairColourOf(doc));
  const d = structuredClone(doc);
  if (!to || !from) return d;
  const a = toLab(...from), b = toLab(...to);
  const delta = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  for (const g of d.groups || []) {
    for (const key of KEYS) {
      const rgb = hexRgb(g[key]);
      if (!rgb) continue;
      const lab = toLab(...rgb);
      g[key] = rgbHex(fromLab(lab[0] + delta[0], lab[1] + delta[1], lab[2] + delta[2]));
    }
  }
  return d;
}
