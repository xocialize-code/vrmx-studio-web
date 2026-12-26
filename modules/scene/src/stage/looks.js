// The ways a scene can be looked at besides as it is: in clay, which shows the shapes without their colours; with its
// edges drawn; and in the evening, which turns the daylight down, so that lamps and what glows show.
import { Color, DoubleSide, LineBasicMaterial, LineSegments, MeshStandardMaterial, WireframeGeometry } from 'three';

export const LOOKS = ['finished', 'evening', 'clay', 'wire'];
export const LOOK_NAMES = { finished: 'Finished', evening: 'Evening', clay: 'Clay', wire: 'Edges' };
/** What is left of the daylight in the evening, and of the sky's own colour. */
const DUSK = 0.1, SKY = 0.03;
/** A scene's light when it says nothing of it. Its evening is as dark as the evening gets: a scene that is set late in the day already isn't turned down a second time. */
const DAY = { intensity: 2, environmentIntensity: 0.4, ambientIntensity: 0.6, backgroundColor: '#c9d3df', skyTopColor: '#6f9bd1', skyHorizonColor: '#dfe7ef' };
const turned = (/** @type {number | undefined} */ v, /** @type {'intensity' | 'environmentIntensity' | 'ambientIntensity'} */ key) => { const own = v ?? DAY[key]; return Math.min(own, Math.max(own, DAY[key]) * DUSK); };

/** What the looks are drawn with, shared by everything. `shown`: a colour as it comes out on this renderer. */
export function lookKit(shown = (/** @type {any} */ c) => new Color(c)) {
  return {
    clay: new MeshStandardMaterial({ color: 0xb9b4ab, roughness: 0.75, side: DoubleSide }),
    glass: new MeshStandardMaterial({ color: 0xb9b4ab, roughness: 0.3, transparent: true, opacity: 0.18, depthWrite: false, side: DoubleSide }),
    lines: new LineBasicMaterial({ color: shown(0x14181c), transparent: true, opacity: 0.4, toneMapped: false }),
  };
}

/** Show everything in one of the looks. */
export function applyLook(world, look, kit) {
  const flat = look === 'clay' || look === 'wire', edges = new Map();
  for (const n of world.things) n.model.traverse((/** @type {any} */ m) => {
    if (!m.isMesh || m.userData.aid) return;
    const own = (m.userData.own ??= m.material), clear = [own].flat().every((x) => x.transparent);
    m.material = flat ? (clear ? kit.glass : kit.clay) : own;
    const has = m.children.find((/** @type {any} */ c) => c.userData.look === 'wire');
    if (look === 'wire' && !has) {
      if (!edges.has(m.geometry)) edges.set(m.geometry, new WireframeGeometry(m.geometry));   // one for all copies of a chair
      const o = new LineSegments(edges.get(m.geometry), kit.lines); o.userData.aid = true; o.userData.look = 'wire'; o.raycast = () => {}; m.add(o);
    } else if (look !== 'wire' && has) { m.remove(has); has.geometry.dispose(); }
  });
  dusk(world, look === 'evening');
  const light = daylightOf(world); for (const n of world.tree.all()) if (n.type === 'Character' && n.vrm) dimRims(n.vrm.scene, light);
}

const grey = (/** @type {Color} */ c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const dimmed = (/** @type {string | undefined} */ hex, /** @type {'backgroundColor' | 'skyTopColor' | 'skyHorizonColor'} */ key, /** @type {number} */ k) => {
  const own = new Color(hex ?? DAY[key]), day = grey(new Color(DAY[key]));
  return `#${own.multiplyScalar(Math.min(1, Math.max(k, (k * day) / Math.max(1e-6, grey(own))))).getHexString()}`;
};
/** The daylight up or down: what the scene says stays kept beside the live values. */
function dusk(world, on) {
  for (const n of world.tree.all()) {
    if (n.type !== 'Environment' && n.type !== 'DirectionalLight') continue;
    const day = (n.dayProps ??= n.props);
    if (!on) { n.props = day; continue; }
    n.props = n.type === 'DirectionalLight' ? { ...day, intensity: turned(day.intensity, 'intensity') }
      : { ...day, environmentIntensity: turned(day.environmentIntensity, 'environmentIntensity'), ambientIntensity: turned(day.ambientIntensity, 'ambientIntensity'),
        backgroundColor: dimmed(day.backgroundColor, 'backgroundColor', SKY), skyTopColor: dimmed(day.skyTopColor, 'skyTopColor', SKY), skyHorizonColor: dimmed(day.skyHorizonColor, 'skyHorizonColor', SKY * 2), groundColor: day.groundColor };
  }
}

/** How bright a scene's daylight is as it is shown now: 1 for a plain day, about 0.1 in the evening look, 0.2 at night. */
export function daylightOf(world) {
  let sun = 0, round = 0, room = 0;
  for (const n of world.tree.all()) {
    if (n.type === 'DirectionalLight') sun += n.props.intensity ?? DAY.intensity;
    if (n.type === 'Environment') { round += n.props.ambientIntensity ?? DAY.ambientIntensity; room += n.props.environmentIntensity ?? DAY.environmentIntensity; }
  }
  return Math.min(1, (sun * 0.3 + round + room) / (DAY.intensity * 0.3 + DAY.ambientIntensity + DAY.environmentIntensity));
}

/**
 * The shine along the outline of anime hair (MToon's rim and matcap) is added after the light, and what of it isn't mixed with
 * the light glows by itself: by day one sees a sheen, in a dark room white sparks. That part goes with the daylight here. The
 * rest, which the lamps light, stays as it is. In a game the same file is drawn as it says.
 */
export function dimRims(/** @type {any} */ who, /** @type {number} */ light) {
  const done = new Set();
  who.traverse((/** @type {any} */ o) => {
    for (const m of [o.material ?? []].flat()) {
      if (!m.isMToonMaterial && !m.isMToonNodeMaterial) continue; if (done.has(m)) continue; done.add(m);
      const own = (m.userData.rims ??= { mix: m.rimLightingMixFactor, rim: m.parametricRimColorFactor.clone(), matcap: m.matcapFactor.clone() });
      if (own.mix >= 1) continue;
      const lit = own.mix + (1 - own.mix) * light;
      m.parametricRimColorFactor.copy(own.rim).multiplyScalar(lit); m.matcapFactor.copy(own.matcap).multiplyScalar(lit); m.rimLightingMixFactor = lit > 0 ? own.mix / lit : 1;
    }
  });
}
