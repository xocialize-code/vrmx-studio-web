// Which places of the studio may let go of their graphics (studio/stage/nap.js), and when. The rule is here and nowhere else; a module only says
// what it has open (`mind`). Approved in vrmx-studio's plan (3D-build-engine docs/optimization-plan.md, decision 1): after 10 minutes out of
// sight, or at once when the computer runs short of memory. Never with something unsaved, with steps left to undo, with something under way,
// or where somebody asked for something lately, as an AI agent does that works in a hidden place.

export const AFTER = 10 * 60_000;

/**
 * @param {object} o
 * @param {(id: string) => any} o.handle what a place has offered the shell, or null
 * @param {() => string[]} o.opened the places there are
 * @param {() => string} o.front the one in front
 * @param {() => number} [o.now]
 */
export function createNaps({ handle, opened, front, now = () => Date.now() }) {
  const left = new Map(), asked = new Map(); // since when nobody sees a place; when somebody else asked it for something
  let away = false, after = AFTER;
  const seen = (/** @type {string} */ id) => id === front() && !away;
  /** Why a place stays as it is, or ''. */
  function why(/** @type {string} */ id, /** @type {boolean} */ short) {
    const h = handle(id), t = now();
    if (!h?.nap) return 'it doesn’t say what it has open';
    if (h.nap.on) return '';
    if (seen(id)) return 'somebody looks at it';
    if (!left.has(id)) left.set(id, t);
    if (!short && t - left.get(id) < after) return 'somebody was there lately';
    if (asked.has(id) && t - asked.get(id) < after) return 'something was asked of it lately';
    const m = h.nap.mind();
    return m.busy ? 'something is under way in it' : m.unsaved ? 'something in it isn’t saved' : m.steps ? 'there are steps to undo in it' : '';
  }
  return {
    /** Another place came to the front. */
    came(/** @type {string} */ id, /** @type {string | null} */ was = null) { left.delete(id); if (was && was !== id) left.set(was, now()); },
    /** The whole page went out of sight, or came back. */
    away(/** @type {boolean} */ on) { if (on === away) return; away = on; if (on) left.set(front(), now()); else left.delete(front()); },
    /** Another place, a host or an agent asks this one for something. */
    asked(/** @type {string} */ id) { asked.set(id, now()); },
    /** Those that may rest do. short: the computer runs short of memory, so nobody waits for the 10 minutes. → every place, whether it rests, and why not */
    check({ short = false } = {}) {
      return opened().map((id) => {
        let no = why(id, short); const h = handle(id);
        if (!no && !h.nap.on) { try { no = h.nap.now(); } catch (e) { no = String(/** @type {any} */ (e)?.message ?? e); console.error(e); } }
        return { id, rests: !!h?.nap?.on, why: no };
      });
    },
    /** For tests: another time than 10 minutes. */
    get after() { return after; }, set after(ms) { after = ms; },
  };
}
