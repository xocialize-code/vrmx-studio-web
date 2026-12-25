// What the page says about a scene, in words: names, sizes, what went wrong and what it doesn't show. No three.js, so it
// can be tested on its own.

/** "door-left" → "Door left"; a name somebody gave is kept as it is. @param {string} id */
export function readable(id) {
  const s = String(id).split('/').pop().replace(/[-_]+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : String(id);
}

/** A length as people say it: "2.8 m", "45 cm", "8 mm". @param {number} m */
export const spoken = (m) => (m >= 0.995 ? `${+m.toFixed(1)} m` : m >= 0.0095 ? `${Math.round(m * 100)} cm` : `${+(m * 1000).toFixed(1)} mm`);
/** Width, height and depth: "45 × 82 × 50 cm", in one unit when they can share it. @param {number[]} size */
export function spokenSize(size) {
  const words = size.map(spoken), units = new Set(words.map((w) => w.split(' ')[1]));
  return units.size === 1 ? `${words.map((w) => w.split(' ')[0]).join(' × ')} ${[...units][0]}` : words.join(' × ');
}

/** What each type of node is called when the page doesn't show or play it. Types that say nothing to the person who looks are left out. */
const NOT_SHOWN = {
  Character: ['character', 'characters'], AudioPlayer: ['sound', 'sounds'], AudioPlayer3D: ['sound', 'sounds'], ParticleEmitter: ['effect', 'effects'],
  AnimationPlayer: ['film sequence', 'film sequences'], GameRules: ['set of game rules', 'sets of game rules'], GameCounter: ['game rule', 'game rules'], GameTimer: ['game rule', 'game rules'],
  GameGoal: ['goal', 'goals'], Checkpoint: ['checkpoint', 'checkpoints'], Dialogue: ['conversation', 'conversations'], SpeechBubble: ['speech bubble', 'speech bubbles'],
};
const QUIET = new Set(['Node3D', 'Item', 'Model', 'Instance', 'Marker', 'Camera', 'Environment', 'DirectionalLight', 'PointLight', 'SpotLight', 'Path3D', 'RigidBody', 'Collider', 'Area', 'BoneAttachment', 'VirtualCamera', 'CameraBrain']);

/**
 * What the scene holds that this page doesn't show, counted, in words: ["2 characters", "1 sound"].
 * @param {string[]} types the type of every node @param {(type: string) => boolean} [known] whether the engine knows it
 */
export function notShown(types, known = () => true) {
  const many = new Map();
  for (const t of types) {
    if (QUIET.has(t)) continue;
    const words = NOT_SHOWN[t] ?? (known(t) ? null : ['thing of a kind this version doesn’t know', 'things of a kind this version doesn’t know']);
    if (words) many.set(words[1], { words, n: (many.get(words[1])?.n ?? 0) + 1 });
  }
  return [...many.values()].map(({ words, n }) => `${n} ${n === 1 ? words[0] : words[1]}`);
}

/** "a, b and c" @param {string[]} list */
export const listed = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);

/** What went wrong with a scene's file, for the person who opened it. @param {any} error */
export function problemOf(error) {
  const problems = Array.isArray(error?.problems) ? error.problems.map((/** @type {any} */ p) => (typeof p === 'string' ? p : p?.message)).filter(Boolean) : [];
  if (error?.name === 'SceneFileError') {
    if (error.code === 'contents') return `This scene is damaged or was changed after it was made. ${problems[0]}${problems.length > 1 ? ` (And ${problems.length - 1} more.)` : ''}`;
    return problems[0] ?? String(error.message);
  }
  if (error?.where) return `“${error.where}” in this scene can’t be shown: ${problems[0] ?? error.message}`;
  return `This scene can’t be opened: ${problems[0] ?? error?.message ?? error}`;
}

/** A licence's address in words, for the ones people meet. @param {string | undefined} url */
export function licenceName(url) {
  if (!url) return '';
  const cc = /creativecommons\.org\/(?:licenses\/([a-z-]+)\/([\d.]+)|publicdomain\/zero)/.exec(url);
  if (cc) return cc[1] ? `CC ${cc[1].toUpperCase()} ${cc[2]}` : 'CC0';
  if (/vrm\.dev\/licenses\/1\.0/.test(url)) return 'VRM Public License 1.0';
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}
