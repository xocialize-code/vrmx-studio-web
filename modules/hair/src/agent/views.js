// What an agent looks at (agent.js): from where, how near, and the locks' ids over the picture so that it can tell them apart.
import { Vector3 } from 'three';
import { allLocks, listed, offHead, pick, said, wayTo } from './locks.js';

/** Where one looks from, as degrees round the head to its own left and up from level. */
const FROM = /** @type {Record<string, number[]>} */ ({ front: [0, 0], left: [90, 0], back: [180, 0], right: [-90, 0], 'front-left': [40, 8], 'front-right': [-40, 8], 'back-left': [140, 8], 'back-right': [-140, 8], above: [0, 85], face: [0, 2] });
export const VIEWS = Object.keys(FROM);
export const USUAL = ['front', 'left', 'back'];

/** One view an agent asks for → { name, way: the unit direction to look from, at?: a place (head-bone metres), size?: how much of it to show }. It throws with what is wrong. */
export function viewOf(doc, head, /** @type {any} */ v) {
  if (v && typeof v === 'object') {
    const a = Number(v.around ?? 0), up = Number(v.up ?? 0); if (!Number.isFinite(a) || !Number.isFinite(up) || Math.abs(up) > 89) throw new Error('a view is a name, or { "around": 60, "up": 10, "near": "c12" }: degrees to her left, degrees up from level (-89 to 89), and what to come close to');
    const way = wayTo(a, 90 - up), name = `${said(a, 0)}° round, ${said(up, 0)}° up`; if (v.near === undefined) return { name, way };
    if (v.near === 'face') return { name: `face, ${name}`, way, ...face(head) };
    const all = pick(doc, v.near), pts = all.flatMap((l) => (l.lines.length ? l.lines.flat() : [l.root])), lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])));
    return { name: `${listed([v.near].flat(), 3)}, ${name}`, way, at: [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), size: Math.max(0.08, Math.hypot(...[0, 1, 2].map((k) => hi[k] - lo[k])) + 0.03) };
  }
  const from = FROM[String(v)]; if (!from) throw new Error(`there is no view ${JSON.stringify(v)}. There are: ${VIEWS.join(', ')}, or { "around": 60, "up": 10, "near": "c12" }`);
  return { name: String(v), way: wayTo(from[0], 90 - from[1]), ...(v === 'face' ? face(head) : {}) };
}
const face = (/** @type {any} */ head) => ({ at: [0, head.chin + 0.075, 0.03], size: 0.25 });

/** The locks' ids where each is seen best, as far as there is room. toWorld: head-bone metres to the picture's world */
function drawIds(/** @type {any} */ g, doc, head, /** @type {any} */ camera, toWorld, /** @type {number} */ w, /** @type {number} */ h) {
  const took = /** @type {number[][]} */ ([]), eye = new Vector3().setFromMatrixPosition(camera.matrixWorld), mid = toWorld(head.centre); let without = 0; g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const l of allLocks(doc).filter((x) => x.lines.length).sort((a, b) => b.length - a.length)) {
    const P = l.lines[0], half = g.measureText(l.id).width / 2 + 3; let done = false;
    for (const t of [0.6, 0.8, 0.45, 0.95, 0.3]) {
      const v = toWorld(offHead(head, P[Math.round((P.length - 1) * t)])), near = v.clone().sub(mid); if (near.setY(0).lengthSq() > 1e-6 && near.dot(eye.clone().sub(mid)) < 0) continue;   // on the far side
      const p = v.project(camera), x = ((p.x + 1) / 2) * w, y = ((1 - p.y) / 2) * h, q = [x - half, y - 7, x + half, y + 7]; if (q[0] < 0 || q[1] < 24 || q[2] > w || q[3] > h || took.some((o) => o[0] < q[2] && o[2] > q[0] && o[1] < q[3] && o[3] > q[1])) continue;
      took.push(q); note(g, l.id, x, y, 14); done = true; break;
    }
    if (!done) without++;
  }
  return without;
}
function note(/** @type {any} */ g, /** @type {string} */ words, /** @type {number} */ x, /** @type {number} */ y, high = 18) { const w = g.measureText(words).width + 8; g.fillStyle = 'rgba(12,16,22,.72)'; g.fillRect(x - w / 2, y - high / 2, w, high); g.fillStyle = '#ffffff'; g.fillText(words, x, y + 0.5); }

/** Several views in one picture, up to four in a row, each with its name. shots: the stage's (stage.js) → { picture: a PNG as base64, without: how many locks got no id } */
export async function sheetOf(shots, doc, head, /** @type {any} */ bytes, /** @type {any[]} */ views, { width, ids = false }) {
  const height = Math.round(width * 1.1), many = Math.min(4, views.length === 4 ? 4 : views.length > 4 ? Math.ceil(views.length / 2) : views.length), sheet = document.createElement('canvas'); sheet.width = width * many; sheet.height = height * Math.ceil(views.length / many);
  const g = /** @type {CanvasRenderingContext2D} */ (sheet.getContext('2d')); let without = 0;
  await shots(bytes, { views, width, height, each: (/** @type {any} */ canvas, /** @type {number} */ i, /** @type {any} */ camera, /** @type {any} */ toWorld) => {
    g.save(); g.translate((i % many) * width, Math.floor(i / many) * height); g.beginPath(); g.rect(0, 0, width, height); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, width, height);
    if (ids) without = Math.max(without, drawIds(g, doc, head, camera, toWorld, width, height));
    g.font = '600 13px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; note(g, views[i].name, 10 + g.measureText(views[i].name).width / 2, 15); g.restore();
  } });
  return { picture: sheet.toDataURL('image/png').split(',')[1], without };
}
