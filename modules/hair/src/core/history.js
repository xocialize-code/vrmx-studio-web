// The undo list: each step is a named snapshot of the whole document, as V1 does it ("Undo / redo (scene snapshots)",
// Stylized HairMesh Creator 1.0.3 by catarackta), with the step's name shown on the Undo and Redo buttons as the
// studio shows them. Documents are mostly small (anchors and settings), so a snapshot is a JSON string. Locks made
// meshes (H2-29) keep every vertex, about 125 characters each, so the list is also held to `maxChars` in all: past it,
// the oldest steps go, though never below `least`.
export const MAX_STEPS = 200;
export const MAX_CHARS = 64e6;
export const LEAST_STEPS = 20;

export function createHistory(doc, { max = MAX_STEPS, maxChars = MAX_CHARS, least = LEAST_STEPS } = {}) {
  let past = []; // [{ name, snap }] — the states before each step
  let future = [];
  let chars = 0; // the past's snapshots, in all
  let present = JSON.stringify(doc);
  return {
    /** Record that `doc` changed, under `name`. Nothing is recorded when it didn't. */
    commit(doc, name) {
      const snap = JSON.stringify(doc);
      if (snap === present) return false;
      past.push({ name, snap: present });
      chars += present.length;
      while (past.length > max || (chars > maxChars && past.length > least)) chars -= past.shift().snap.length;
      present = snap;
      future = [];
      return true;
    },
    /** The document before the last step, or null. */
    undo() {
      const s = past.pop();
      if (!s) return null;
      chars -= s.snap.length;
      future.push({ name: s.name, snap: present });
      present = s.snap;
      return JSON.parse(present);
    },
    redo() {
      const s = future.pop();
      if (!s) return null;
      past.push({ name: s.name, snap: present });
      chars += present.length;
      present = s.snap;
      return JSON.parse(present);
    },
    /** Whether `doc` is as it was after the last step: not while something is being dragged. The next id doesn't count, which a drawing that was given up leaves behind. */
    at(doc) { const bare = (d) => JSON.stringify({ ...d, nextId: 0 }); return JSON.stringify(doc) === present || bare(doc) === bare(JSON.parse(present)); },
    /** Start over from `doc` (a document opened). */
    reset(doc) { past = []; future = []; chars = 0; present = JSON.stringify(doc); },
    get undoName() { return past.length ? past[past.length - 1].name : null; },
    get redoName() { return future.length ? future[future.length - 1].name : null; },
    get size() { return past.length; },
  };
}
