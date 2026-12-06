// The sketches in the viewport (H2-31, core/sketch.js): each stroke a line on the overlay, drawn over everything, shown
// while the view looks from its side (or always). Like the reference pictures, they are checked every frame (tick), so
// turning the view brings each side's strokes in and out; hidden with the overlay in Try On and the item's picture.
import * as THREE from 'three';
import { sketchShows } from '../core/sketch.js';

// drawn after the editor's own lines and walls (overlay.js puts those at 900 and just under), so a plan reads over the hair
const ABOVE = 960;
const above = (line) => { line.object.renderOrder = ABOVE; return line; };

export function createSketchLayer(overlay, stage) {
  let lines = []; // [{ stroke, line }]
  let ownView = true, shownFlag = true, live = null;
  const toViewer = new THREE.Vector3(), centre = new THREE.Vector3(), inv = new THREE.Matrix4();

  function clear() { for (const l of lines) l.line.dispose(); lines = []; }

  /** The direction from the head towards the camera, in head-bone space. */
  function viewerDir() {
    const bone = stage.headBone;
    if (!bone) return [0, 0, 1];
    bone.updateWorldMatrix(true, false);
    toViewer.subVectors(stage.camera.position, centre.setFromMatrixPosition(bone.matrixWorld)).normalize();
    toViewer.transformDirection(inv.copy(bone.matrixWorld).invert());
    return [toViewer.x, toViewer.y, toViewer.z];
  }

  return {
    viewerDir,
    /** Show these strokes; `own`: each only from its side. */
    set(strokes, { own = true, shown = true } = {}) {
      clear();
      ownView = own; shownFlag = shown;
      for (const s of strokes || []) lines.push({ stroke: s, line: above(overlay.polyline(s.points, { color: s.colour, width: s.width, onTop: true })) });
      this.tick();
    },
    /** Whether a stroke shows now (for the eraser: only what can be seen is rubbed out). */
    shows(stroke) { return shownFlag && sketchShows(stroke.side, viewerDir(), ownView); },
    /** The stroke being drawn (head-space points), in its colour and width; null ends it. */
    setLive(points, o = {}) {
      if (live) { live.dispose(); live = null; }
      if (points && points.length >= 2) live = above(overlay.polyline(points, { color: o.colour, width: o.width, onTop: true }));
    },
    tick() {
      if (!lines.length) return;
      const v = viewerDir();
      for (const l of lines) l.line.object.visible = shownFlag && l.stroke.points.length >= 2 && sketchShows(l.stroke.side, v, ownView);
    },
    dispose() { clear(); if (live) live.dispose(); live = null; },
  };
}
