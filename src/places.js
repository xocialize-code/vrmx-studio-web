// The selector's entries, made from the list of modules (./modules.ts). Most modules are an entry of their own. Those that
// make clothes (`place: 'clothes'`) share one, Clothes: it brings the Avatar Editor to the front with its Clothes panel,
// where what the character wears is listed, each garment with the button that edits it in the module that made it. So
// nobody has to know which tool makes a skirt before there is one.
export const PLACES = Object.freeze({ clothes: Object.freeze({ id: 'clothes', name: 'Clothes', title: 'Clothes', icon: 'shirt', module: 'avatar' }) });

/** modules: the shell's list. → [{ id, name, title, icon, module: what comes to the front, of: [the modules behind it] }] */
export function placesOf(modules) {
  const out = [];
  for (const m of modules) {
    const shared = PLACES[m.place], there = shared && modules.some((x) => x.id === shared.module);
    if (!there) { out.push({ id: m.id, name: m.name, title: m.title, icon: m.icon, module: m.id, of: [m.id] }); continue; }
    const p = out.find((x) => x.id === shared.id);
    if (p) p.of.push(m.id); else out.push({ ...shared, of: [m.id] });
  }
  return out;
}

/** The entry that is lit. active: the module in front; shown: what that module says it is showing (its handle's place()), if it has a say. */
export function placeAt(places, active, shown = null) {
  return places.find((p) => p.id === shown && p.module === active)?.id ?? places.find((p) => p.of.includes(active))?.id ?? null;
}
