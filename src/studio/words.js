// Small helpers for what a module tells an AI agent in words, the same in all of them.

/** Stops with a sentence that says what is wrong. @returns {never} */
export const no = (/** @type {string} */ text) => { throw new Error(text); };
export const said = (/** @type {number} */ v, digits = 1) => `${+v.toFixed(digits) + 0}`;
export const listed = (/** @type {any[]} */ all, most = 40) => (all.length ? all.slice(0, most).join(', ') + (all.length > most ? ` and ${all.length - most} more` : '') : 'none');
export const many = (/** @type {number} */ n, /** @type {string} */ one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const same = (/** @type {string} */ a, /** @type {string} */ b) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base' }) === 0;
/** One word that somebody may have wrapped: "Tall", { "figure": "Tall" } and { "Tall": true } are the same. */
export const word = (/** @type {any} */ v) => (v && typeof v === 'object' ? String(Object.values(v).find((x) => typeof x === 'string') ?? Object.keys(v)[0] ?? '') : v);
