// The ways a scene can be looked at besides as it is: in clay, which shows the shapes without their colours; with its
// edges drawn; and in the evening, which turns the daylight down, so that lamps and what glows show.
import { Color, DoubleSide, LineBasicMaterial, LineSegments, MeshStandardMaterial, WireframeGeometry } from 'three';

export const LOOKS = ['finished', 'evening', 'clay', 'wire'];
export const LOOK_NAMES = { finished: 'Finished', evening: 'Evening', clay: 'Clay', wire: 'Edges' };
/** What is left of the daylight in the evening, and of the sky's own colour. */
const DUSK = 0.1, SKY = 0.03;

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
}

const dimmed = (/** @type {string} */ hex, /** @type {number} */ k) => `#${new Color(hex).multiplyScalar(k).getHexString()}`;
/** The daylight up or down: what the scene says stays kept beside the live values. */
function dusk(world, on) {
  for (const n of world.tree.all()) {
    if (n.type !== 'Environment' && n.type !== 'DirectionalLight') continue;
    const day = (n.dayProps ??= n.props);
    if (!on) { n.props = day; continue; }
    n.props = n.type === 'DirectionalLight' ? { ...day, intensity: (day.intensity ?? 2) * DUSK }
      : { ...day, environmentIntensity: (day.environmentIntensity ?? 0.4) * DUSK, ambientIntensity: (day.ambientIntensity ?? 0.6) * DUSK,
        backgroundColor: dimmed(day.backgroundColor ?? '#c9d3df', SKY), skyTopColor: dimmed(day.skyTopColor ?? '#6f9bd1', SKY), skyHorizonColor: dimmed(day.skyHorizonColor ?? '#dfe7ef', SKY * 2), groundColor: day.groundColor };
  }
}
