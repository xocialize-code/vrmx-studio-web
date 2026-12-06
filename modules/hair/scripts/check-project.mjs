// Checks the hair project (gap plan A2, src/core/project.js) without a browser: written as a ZIP in the Library's layout
// and read back, every file the same to the byte; hair.json readable by the Mac app's decoder (sorted keys, ISO dates
// without fractions, an upper-case UUID); damaged or foreign ZIPs refused with a message, never thrown.
// Run: node scripts/check-project.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { writeProject, readProject, projectFiles, folderName, licenceOf, withLicence, stamp, newId, PROJECT_FORMAT } from '../src/core/project.js';
import { writeZip, readZip } from '../../../../vrmx-core/src/zip.js';
import { describeGlb, patchGlb } from '../src/viewport/generated.js';
import { parseGlb, readAccessor } from '../../../../vrmx-core/src/glb.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const glb = new Uint8Array(readFileSync(here('../public/samples/hair-mesh.glb')));
const enc = new TextEncoder();
// an edited copy: every vertex of the first primitive moved 1 cm up
const g0 = parseGlb(glb), prim = g0.json.meshes[0].primitives[0];
const pos = Float32Array.from(readAccessor(g0.json, g0.bin, prim.attributes.POSITION).data ?? readAccessor(g0.json, g0.bin, prim.attributes.POSITION));
for (let i = 1; i < pos.length; i += 3) pos[i] += 0.01;
const edited = patchGlb(glb, [{ mesh: 0, primitive: 0, position: pos }]);
// a 1 × 1 PNG, made here (no third-party picture)
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const item = writeZip([{ name: 'vrmxw.json', data: enc.encode('{"stand-in":true}') }]);
const delta = new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 0.002 : 0));
const doc = JSON.stringify({ format: 'stand-in document', curves: [] });

const p = {
  id: newId(), name: 'Long: Fringe/Test', created: '2026-12-04T10:00:00Z', modified: '2026-12-04T11:00:00Z',
  document: doc,
  generated: { bytes: glb, name: 'hair-mesh.glb', edited, look: { mode: 'solid', opacity: 0.45, visible: true, tint: false },
    placement: { t: [0, 0.01, 0], r: [0, 0, 0], s: [1, 1, 1], u: 1, fit: [1.2, 0, 0, 0, 0, 1.1, 0, 0, 0, 0, 1.3, 0, 0, -0.1, 0.02, 1], matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
    warp: [{ mesh: 0, delta }] },
  licences: withLicence(withLicence([], licenceOf(describeGlb(glb), 'hair-mesh.glb')), licenceOf(describeGlb(glb), 'hair-mesh.glb')),
  references: { front: { bytes: png, type: 'image/png', name: 'front-sketch.png', opacity: 0.4, scale: 1.2, lift: 0.01, visible: true } },
  onlyOwnView: false,
  output: { bytes: item, thumbnail: png },
};
const zip = writeProject(p);
const names = readZip(zip).map((e) => e.name);
const r = readProject(zip);
const q = r.project || {};
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);
const m = r.manifest || {};
const root = folderName(p.name);
const checks = {
  layout: names[0] === `${root}/hair.json` && ['Design/hairstyle.json', 'Design/generated.glb', 'Design/edited.glb', 'References/front.png', `Output/${root}.vrmxw`, 'Output/thumbnail.png'].every((n) => names.includes(`${root}/${n}`)),
  folderNameSafe: root === 'Long- Fringe-Test' && folderName('  ..hidden ') === 'hidden' && folderName('') === 'Hair Design',
  opens: r.ok === true,
  generatedSameBytes: same(q.generated?.bytes, glb),
  editedSameBytes: same(q.generated?.edited, edited),
  documentSame: q.document === doc,
  placementSame: canon(q.generated?.placement) === canon(p.generated.placement),
  lookSame: canon(q.generated?.look) === canon(p.generated.look),
  warpSame: q.generated?.warp?.length === 1 && q.generated.warp[0].mesh === 0 && same(q.generated.warp[0].delta, delta),
  referenceSame: same(q.references?.front?.bytes, png) && q.references.front.opacity === 0.4 && q.references.front.scale === 1.2 && q.references.front.name === 'front-sketch.png' && q.onlyOwnView === false,
  outputSame: same(q.output?.bytes, item) && same(q.output?.thumbnail, png),
  licenceKeptOnce: q.licences?.length === 1 && q.licences[0].attribution === 'Built with DINOv3' && q.licences[0].source === 'hair-mesh.glb' && m.madeFrom === 'generated',
  // the Mac app's decoder: format, sorted keys, ISO 8601 without fractions, an upper-case UUID
  manifestForSwift: m.format === PROJECT_FORMAT && m.version === 1 && /^[0-9A-F-]{36}$/.test(m.id)
    && JSON.stringify(Object.keys(m)) === JSON.stringify(Object.keys(m).sort()) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(stamp()) && m.created === p.created,
  sameBytesTwice: Buffer.from(writeProject(p)).equals(Buffer.from(zip)),
  storedOpensToo: readProject(writeProject(p, { store: true })).ok,
};
// hair.json at the ZIP's root (a folder zipped from inside) opens as well
const flat = writeZip([...projectFiles(p).files].map(([name, data]) => ({ name, data })));
checks.rootManifestOpens = readProject(flat).ok;
// refused, with a message
const refuse = (bytes) => { try { const x = readProject(bytes); return !x.ok && typeof x.message === 'string'; } catch { return false; } };
const files = projectFiles(p).files;
const without = (path) => writeZip([...files].filter(([k]) => k !== path).map(([name, data]) => ({ name, data })));
const withManifest = (o) => writeZip([...files].map(([name, data]) => ({ name, data: name === 'hair.json' ? enc.encode(JSON.stringify({ ...JSON.parse(new TextDecoder().decode(data)), ...o })) : data })));
checks.refusesNoManifest = refuse(without('hair.json'));
checks.refusesMissingFile = refuse(without('Design/edited.glb'));
checks.refusesOtherFormat = refuse(withManifest({ format: 'vrmx-studio-eye-design' }));
checks.refusesNewerVersion = refuse(withManifest({ version: 2 }));
checks.refusesNotZip = refuse(enc.encode('not a zip'));
// a design with nothing but a document is still a project
checks.documentOnly = (() => { const x = readProject(writeProject({ name: 'Plain', document: doc })); return x.ok && x.project.generated === null && x.manifest.madeFrom === undefined; })();

console.log('project:', JSON.stringify({ entries: names.length, bytes: zip.length, root }));
console.log('checks:', JSON.stringify(checks));
if (!Object.values(checks).every(Boolean)) process.exit(1);
