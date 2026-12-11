// What a wear left off, in words. A character wears one item in a slot, and a dress takes the place of a top and of what
// is worn on the legs (VRMX-A §7.2), so of several items put on together the later takes the earlier off. The closet's
// operations do that silently; the store reports it (store.js wearItems → left) and this says it.

const q = (name) => `“${name}”`;

/**
 * The items a wear left off, as one sentence, or '' when there are none.
 * @param {{ id: string, name: string, by: { id: string, name: string } | null }[]} left
 */
export function leftOffText(left) {
  if (!left?.length) return '';
  const each = left.map((l) => (l.by ? `${q(l.name)} (${q(l.by.name)} takes its place)` : q(l.name)));
  const what = left.length === 1 ? `${each[0]} was left off` : `${each.slice(0, -1).join(', ')} and ${each.at(-1)} were left off`;
  return `${what}. A character wears one item in a slot, and a dress takes the place of a top and of what is worn on the legs. ${left.length === 1 ? 'It is' : 'They are'} in the closet as ${left.length === 1 ? 'a spare' : 'spares'}.`;
}
