// Sketching (PRD H2-31, src/core/sketch.js): strokes on the plane of the side the view looks from, simplified and
// rounded as the project keeps them, shown from their side, rubbed out by the eraser, traced onto the head as locks in
// one step, and kept with the project (never in the hairstyle).
import { describe, it, expect } from 'vitest';
import { SKETCH, SKETCH_SIDES, sideOfView, sketchShows, sidePlane, onPlane, simplifyStroke, makeStroke, readSketches, writeSketches, strokesAt, traceStroke } from '../src/core/sketch.js';
import { projectFiles, projectFromFiles } from '../src/core/project.js';
import { createEditor } from '../src/editor.js';
import { newDocument, serializeDocument } from '../src/core/document.js';

const line = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));

describe('sketch strokes', () => {
  it('belong to the side the view looks from most nearly, and show while it is that side (or always)', () => {
    expect(sideOfView([0, 0, 1])).toBe('front');
    expect(sideOfView([0.3, 0.2, -0.9])).toBe('back');
    expect(sideOfView([0.9, 0.1, 0.3])).toBe('left');
    expect(sideOfView([-0.9, 0.1, 0.3])).toBe('right');
    expect(sideOfView([0.1, 0.95, 0.2])).toBe('top');
    expect(sideOfView([0.1, -0.95, 0.2])).toBe('bottom');
    expect(sketchShows('front', [0, 0, 1])).toBe(true);
    expect(sketchShows('front', [Math.sin(0.6), 0, Math.cos(0.6)])).toBe(true); // 34°
    expect(sketchShows('front', [Math.sin(0.8), 0, Math.cos(0.8)])).toBe(false); // 46°: the left now
    // a stroke drawn from any view shows from that view: its side is the view's own (a three-quarter view, from below)
    for (const v of [[0.7, 0.1, 0.71], [0.71, 0.1, 0.7], [0.5, 0.5, 0.5], [0.1, -0.9, 0.3], [-0.6, -0.6, -0.5]]) expect(sketchShows(sideOfView(v), v)).toBe(true);
    expect(sketchShows('front', [0, 0, -1])).toBe(false);
    expect(sketchShows('front', [0, 0, -1], false)).toBe(true);
    expect(sketchShows('nowhere', [0, 0, 1])).toBe(false);
  });

  it('lie on the side\'s plane through the head\'s middle, where the pointer\'s ray meets it', () => {
    const pl = sidePlane('left', [0.01, 0.1, 0]);
    expect(pl.normal).toEqual(SKETCH_SIDES.left);
    onPlane(pl, [1, 0.2, 0.05], [-1, 0, 0]).forEach((v, k) => expect(v).toBeCloseTo([0.01, 0.2, 0.05][k], 12));
    expect(onPlane(pl, [1, 0.2, 0.05], [0, 0, -1])).toBe(null); // along it
    expect(onPlane(pl, [1, 0.2, 0.05], [1, 0, 0])).toBe(null); // behind
    const front = sidePlane('front', [0, 0.09, 0]), p = onPlane(front, [0.1, 0.2, 1], [-0.05, -0.1, -1]);
    expect(p[2]).toBeCloseTo(0, 12);
  });

  it('are simplified to within 0.6 mm, the ends kept, a straight run down to two points', () => {
    const straight = line(50, (t) => [t * 0.1, 0.05, 0]);
    expect(simplifyStroke(straight)).toEqual([[0, 0.05, 0], [0.1, 0.05, 0]]);
    const arc = line(200, (t) => [0.05 * Math.cos(t * Math.PI), 0.05 * Math.sin(t * Math.PI), 0]);
    const s = simplifyStroke(arc);
    expect(s.length).toBeGreaterThan(5);
    expect(s.length).toBeLessThan(40);
    expect(s[0]).toEqual(arc[0]);
    expect(s.at(-1)).toEqual(arc.at(-1));
    for (const p of arc) { // every drawn point within the tolerance of the simplified line
      let best = Infinity;
      for (let k = 1; k < s.length; k++) {
        const a = s[k - 1], b = s[k], ab = b.map((v, i) => v - a[i]), ap = p.map((v, i) => v - a[i]);
        const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
        best = Math.min(best, Math.hypot(...p.map((v, i) => v - a[i] - ab[i] * t)));
      }
      expect(best).toBeLessThanOrEqual(SKETCH.tolerance + 1e-9);
    }
  });

  it('are kept rounded to 0.01 mm with a known side, colour and width; a click is no stroke', () => {
    const k = makeStroke([[0.0123456, 0.1, 0], [0.05, 0.1234567, 0], [Number.NaN, 0, 0]], { side: 'up', colour: 'red', width: 7 });
    expect(k.points).toEqual([[0.01235, 0.1, 0], [0.05, 0.12346, 0]]);
    expect(k).toMatchObject({ side: 'front', colour: SKETCH.colours[0], width: SKETCH.width });
    expect(makeStroke([[0, 0, 0], [0.00001, 0, 0]])).toBe(null);
    expect(makeStroke([[0, 0, 0]])).toBe(null);
    expect(makeStroke([[0, 0, 0], [0.01, 0, 0]], { side: 'back', colour: '#80ED99', width: 8 })).toMatchObject({ side: 'back', colour: '#80ed99', width: 8 });
  });

  it('read back leaving out anything unreadable, and with ids made unique', () => {
    const a = makeStroke([[0, 0, 0], [0.02, 0, 0]], { id: 'x' });
    const out = readSketches([a, { ...a, points: a.points.map((p) => [p[0], p[1] + 0.01, p[2]]) }, null, { points: 'no' }, { points: [[0, 0, 0]] }]);
    expect(out).toHaveLength(2);
    expect(out[0].id).toBe('x');
    expect(out[1].id).not.toBe('x');
    expect(readSketches('nothing')).toEqual([]);
    expect(readSketches(writeSketches(out))).toEqual(out);
  });

  it('are picked by the eraser where a segment passes within 8 px of the pointer, only among those shown', () => {
    const a = makeStroke([[0, 0, 0], [0.1, 0, 0]], { id: 'a' }), b = makeStroke([[0, 0.05, 0], [0.1, 0.05, 0]], { id: 'b', side: 'back' });
    const project = (p) => [p[0] * 1000, -p[1] * 1000]; // 1 mm a pixel
    expect(strokesAt([a, b], project, 50, 5)).toEqual(['a']);
    expect(strokesAt([a, b], project, 50, -49)).toEqual(['b']);
    expect(strokesAt([a, b], project, 50, -25)).toEqual([]);
    expect(strokesAt([a, b], project, 50, -49, 8, (s) => s.side === 'front')).toEqual([]);
    expect(strokesAt([a, b], project, 105, 3)).toEqual(['a']); // past the end, within reach of it
  });

  it('are traced along their side onto the surface they meet, points that miss staying on the plane', () => {
    // a ball of 8 cm round the head's middle stands in for the head; the stroke runs from over it to below it
    const R = 0.08, c = [0, 0.09, 0];
    const facing = (p, dir) => { // the first point of the ball along the line through p in `dir`, coming from far back
      const o = p.map((v, i) => v - dir[i] * 2), oc = o.map((v, i) => v - c[i]);
      const b = oc[0] * dir[0] + oc[1] * dir[1] + oc[2] * dir[2], q = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - R * R, disc = b * b - q;
      if (disc < 0) return null;
      const t = -b - Math.sqrt(disc);
      return o.map((v, i) => v + dir[i] * (t - 0.002));
    };
    const s = makeStroke([[0.02, 0.12, 0], [0.02, 0.0, 0]], { side: 'front' });
    const traced = traceStroke(s, facing);
    expect(traced.length).toBeGreaterThan(30); // a few millimetres apart
    const top = traced[0], low = traced.at(-1);
    const r = Math.hypot(top[0] - c[0], top[1] - c[1], top[2] - c[2]); // on the ball, lifted 2 mm towards the viewer
    expect(r).toBeGreaterThan(R);
    expect(r).toBeLessThan(R + 0.0021);
    expect(top[2]).toBeGreaterThan(0.05);
    expect(low).toEqual([0.02, 0, 0]); // past the ball: on the plane
    // from the left, the same line lands on the ball's left side
    const left = traceStroke(makeStroke([[0, 0.12, 0.02], [0, 0.1, 0.02]], { side: 'left' }), facing);
    expect(left[0][0]).toBeGreaterThan(0.05);
  });
});

describe('sketches in the project and the editor', () => {
  it('are kept in hair.json with the own-view setting, and read back the same', () => {
    const strokes = [makeStroke([[0, 0.1, 0], [0.03, 0.05, 0], [0.05, 0.0, 0]], { side: 'front', colour: '#ffd166', width: 8 }), makeStroke([[0, 0.12, 0], [0, 0.06, -0.04]], { side: 'left' })];
    const { manifest, files } = projectFiles({ name: 'Plan', document: serializeDocument(newDocument()), sketches: strokes, sketchOwnView: false });
    expect(manifest.sketches.ownView).toBe(false);
    expect(manifest.sketches.strokes).toHaveLength(2);
    const back = projectFromFiles(files);
    expect(back.ok).toBe(true);
    expect(back.project.sketches).toEqual(strokes);
    expect(back.project.sketchOwnView).toBe(false);
    // none: nothing in hair.json, and none read back
    const plain = projectFiles({ name: 'Plain', document: null });
    expect('sketches' in plain.manifest).toBe(false);
    expect(projectFromFiles(plain.files).project.sketches).toEqual([]);
    // never in the hairstyle
    expect(new TextDecoder().decode(files.get('Design/hairstyle.json'))).not.toContain('sketch');
  });

  it('are traced into locks in one step, all selected; undone together; flat locks while Draw makes them', () => {
    const ed = createEditor({ storage: null });
    ed.open(serializeDocument(newDocument()));
    const start = ed.saveText();
    const made = ed.addStrokes([[[0.02, 0.15, 0.06], [0.03, 0.1, 0.09], [0.035, 0.05, 0.09]], [[-0.02, 0.15, 0.06], [-0.03, 0.08, 0.09]], [[0, 0, 0]]]);
    expect(made).toHaveLength(2);
    expect(ed.document.curves).toHaveLength(2);
    expect(ed.sel.curves).toEqual(made.map((c) => c.id));
    expect(ed.ui.undoName).toBe('Trace 2 sketches into locks');
    ed.undo();
    expect(ed.saveText()).toBe(start);
    ed.ui.lock = true;
    const one = ed.addStrokes([[[0.02, 0.15, 0.06], [0.03, 0.1, 0.09], [0.035, 0.05, 0.09]]], { view: [0, 0, 1] });
    expect(ed.ui.undoName).toBe(`Trace a sketch into ${one[0].name}`);
    expect(ed.document.ribbons?.length).toBe(1);
    expect(ed.addStrokes([])).toEqual([]);
  });
});
