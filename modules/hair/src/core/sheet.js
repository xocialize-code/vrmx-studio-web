// A hair sheet (PRD H2-21's blank cage): a lattice that starts with no locks in it and is itself a sheet of hair. New
// Hair Sheet hangs a sheet of walled curves from a row of roots on the head, on the side the view looks at, and puts a
// cage on it: a grid of points (4 across, 3 down to start) one point deep, lying in the sheet's own frame. Dragging the
// cage's points shapes the whole sheet; its curves have more anchors than the cage has points, and its walls make the
// mesh through those anchors as any lock's, so the cage's points stay apart from the mesh's density. Done leaves the
// sheet as ordinary walled locks.
//
// The sheet is a curtain (curtain.js) hung from roots made for it, so it follows the head down and falls straight past
// it, kept off the body as a curtain is. Plain maths, no three.js.
import { add, sub, scale, normalize, cross, length } from './vec.js';
import { addAnchor, getCurve, nextName } from './document.js';
import { makeCurtain } from './curtain.js';

// rise: the roots' height on the head, in degrees above its centre; width: along the head; length: each curve's
export const SHEET = Object.freeze({ across: 4, down: 3, strands: 7, width: 0.12, length: 0.18, rise: 30, gap: 0.004, spacing: 0.025 });

/**
 * The sheet's roots: `strands` points `gap` off the head (surface: scalp.js headSurface), facing `view` (pointing back
 * towards the camera; from above or below, the front), `rise` degrees up, spread `width` along the head. → [[x, y, z]…]
 */
export function sheetRoots(surface, view, o = {}) {
  const s = { ...SHEET, ...o }, C = surface.centre;
  let h = [view[0], 0, view[2]];
  h = length(h) < 1e-6 ? [0, 0, 1] : normalize(h);
  const az0 = Math.atan2(h[0], h[2]), el = (s.rise * Math.PI) / 180;
  const dirAt = (az) => [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  const r0 = surface.radius(dirAt(az0)) ?? surface.size;
  const spread = s.width / Math.max(0.02, r0 * Math.cos(el));
  return Array.from({ length: s.strands }, (_, i) => {
    const d = dirAt(az0 + spread * (s.strands > 1 ? i / (s.strands - 1) - 0.5 : 0));
    return add(C, scale(d, (surface.radius(d) ?? r0) + s.gap));
  });
}

/**
 * The sheet's frame: across (first root to last), down (the curves' mean way, made square to across) and out of the
 * sheet. → [across, down, out], unit and square to each other
 */
export function sheetFrame(doc, curveIds) {
  const cs = curveIds.map((id) => getCurve(doc, id)), at = (a) => doc.anchors[a];
  const across = normalize(sub(at(cs[cs.length - 1].anchors[0]), at(cs[0].anchors[0])));
  let down = [0, 0, 0];
  for (const c of cs) down = add(down, normalize(sub(at(c.anchors[c.anchors.length - 1]), at(c.anchors[0]))));
  let out = cross(across, normalize(down));
  if (length(out) < 1e-6) out = cross(across, [0, -1, 0]);
  out = normalize(out);
  return [across, cross(out, across), out];
}

/**
 * Make a hair sheet in `doc` (changed in place): its roots, the curves walled into one lock in a group of its own
 * ("Sheet"), and the frame for its cage. → { group, curves, walls, anchors (every anchor of it), axes } or null
 */
export function makeSheet(doc, surface, view, o = {}, body = null) {
  const s = { ...SHEET, ...o };
  const ids = sheetRoots(surface, view, s).map((p) => addAnchor(doc, p));
  const r = makeCurtain(doc, { anchors: ids }, { length: s.length, hem: 0, between: 0, spacing: s.spacing, gap: s.gap }, surface, body);
  if (!r) { for (const id of ids) delete doc.anchors[id]; return null; }
  r.group.name = nextName(doc.groups, 'Sheet');
  const curveIds = r.curves.map((c) => c.id);
  const anchors = [...new Set(curveIds.flatMap((id) => getCurve(doc, id).anchors))];
  return { group: r.group, curves: curveIds, walls: r.walls, anchors, axes: sheetFrame(doc, curveIds), slid: r.slid, stuck: r.stuck };
}
