// The built-in elements of the Preset Library (gap plan B14, PRD H2-16). Ours: lifted out of the sample hair (made by
// samples/generate.js on Spec's head) or drawn here in numbers on the same head, so every point is head-bone space of
// Spec. Nothing in them comes from another tool's presets or from a reference picture.
//
// Each: { id, name, about, view (where its picture is taken from: front, back or left), make(sample) → element }, where
// `sample` is the sample hair's document; an element is a document (element.js).
import { newDocument, addCurve, addTube, addRibbon, getGroup, nextName } from './document.js';
import { extractElement } from './element.js';
import { sampleCurves } from './wall.js';
import { add, scale, normalize, cross } from './vec.js';

const groupNamed = (doc, name) => doc.groups.find((g) => g.name === name);
/** A sample group's walled curves (its clumps), leaving out the profile locks drawn in it. */
function clumpsOf(doc, name) {
  const g = groupNamed(doc, name), locks = new Set((doc.tubes || []).map((t) => t.curve));
  return { groups: [g.id], curves: doc.curves.filter((c) => c.group === g.id && !locks.has(c.id)).map((c) => c.id) };
}
/** The profile lock drawn in a sample group, alone in a group of its own name, not mirrored. */
function lockOf(doc, name, rename) {
  const g = groupNamed(doc, name), t = (doc.tubes || []).find((x) => x.group === g.id);
  const { element } = extractElement(doc, { groups: [g.id], curves: [t.curve] });
  const eg = element.groups[0];
  eg.name = rename; eg.sym = false;
  element.tubes[0].name = rename;
  return element;
}
const must = (r) => { if (r.error) throw new Error(r.error); return r.element; };

/**
 * A bun: one thick round lock (11 mm radius at the root) coiled two and a quarter turns on the back of the head, high, from wide at its root to a
 * small tight centre that stands off the head. Drawn as numbers: a spiral in the plane tangent to the head there.
 */
function makeBun() {
  const el = newDocument();
  const g = el.groups[0];
  g.name = 'Bun'; g.color = '#4d3a30';
  g.conv.tip = 'point';
  const centre = [0, 0.168, -0.104], out = normalize([0, 0.35, -1]); // on the back of the crown, facing back and up
  const u = [1, 0, 0], v = normalize(cross(out, u));
  const pts = [], turns = 2.25, n = 28;
  for (let i = 0; i <= n; i++) {
    const s = i / n, a = s * turns * 2 * Math.PI;
    const r = 0.03 * (1 - s) + 0.007 * s, h = 0.026 * Math.sqrt(s); // inwards and outwards as it coils
    pts.push(add(add(centre, scale(out, h)), add(scale(u, r * Math.cos(a)), scale(v, r * Math.sin(a)))));
  }
  const c = addCurve(el, pts, { group: g.id, name: 'Bun' });
  c.round = 0.6; c.fair = 0.5;
  const t = addTube(el, c.id, { profile: 'Circle', radius: 0.011, samples: sampleCurves(el) });
  t.name = 'Bun';
  return el;
}

/** A flat lock down the middle of the back, from the sample's longest back clump curve, seen from behind. */
function makeFlatLock(sample) {
  const g = groupNamed(sample, 'Back');
  const longest = sample.curves.filter((c) => c.group === g.id).sort((x, y) => y.anchors.length - x.anchors.length || (Math.abs(sample.anchors[x.anchors[0]][0]) - Math.abs(sample.anchors[y.anchors[0]][0])))[0];
  const el = must(extractElement(sample, { groups: [g.id], curves: [longest.id] }));
  const eg = el.groups[0];
  eg.name = 'Flat lock';
  const r = addRibbon(el, el.curves[0].id, { w: 0.012, view: [0, 0, -1] });
  r.name = nextName([], 'Flat lock');
  return el;
}

export const BUILT_IN_ELEMENTS = Object.freeze([
  { id: 'fringe', name: 'Fringe', about: 'Four clumps across the forehead, each a walled lock', view: 'front', make: (s) => must(extractElement(s, clumpsOf(s, 'Fringe'))) },
  { id: 'sides', name: 'Side locks', about: 'A mirrored pair of clumps past the ears to the jaw', view: 'front', make: (s) => must(extractElement(s, clumpsOf(s, 'Sides'))) },
  { id: 'back', name: 'Back', about: 'Clumps from the crown down the back to the shoulders', view: 'back', make: (s) => must(extractElement(s, clumpsOf(s, 'Back'))) },
  { id: 'ringlet', name: 'Ringlet', about: 'A round curled lock by the ear', view: 'front', make: (s) => lockOf(s, 'Sides', 'Ringlet') },
  { id: 'sprig', name: 'Upturned strand', about: 'A small three-sided lock standing up from the parting', view: 'left', make: (s) => lockOf(s, 'Fringe', 'Upturned strand') },
  { id: 'flat', name: 'Flat lock', about: 'One flat lock down the middle of the back', view: 'back', make: makeFlatLock },
  { id: 'bun', name: 'Bun', about: 'A thick lock coiled high on the back of the head', view: 'back', make: () => makeBun() },
]);

/** A built-in element by id, made from the sample hair's document. → the element (a document) */
export function builtInElement(id, sample) {
  const p = BUILT_IN_ELEMENTS.find((x) => x.id === id);
  if (!p) throw new Error(`no built-in element ${id}`);
  const el = p.make(sample);
  if (!getGroup(el, el.groups[0]?.id)) throw new Error(`built-in element ${id} came out empty`);
  return el;
}
