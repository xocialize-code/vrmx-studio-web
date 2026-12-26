// Who walks through the scenes here: Spec, the other published figures, or one of the characters that came from the Avatar Editor (the last five, src/studio/people.js, shared with the other modules).
// Whoever it is belongs to the page and never to a scene. How a character's file becomes somebody who can walk is in scene/who.js.
import { ref, shallowRef } from 'vue';
import * as kept from '@/people.js';

const WHO = 'vrmx-scenes:who';
interface Person { id: string; name: string; kind: 'figure' | 'own'; bytes: Uint8Array; suit?: any }
interface Card { id: string; name: string; picture?: Blob | null }

/** changed: somebody else walks from now on. avatar: the Avatar Editor's own part for the others, when it is open */
export function useWho({ changed, avatar }: { changed: () => Promise<unknown>; avatar: () => any }) {
  const who = shallowRef<{ id: string; name: string; kind: 'figure' | 'own' }>({ ...kept.FIGURES[0], kind: 'figure' }), people = shallowRef<Card[]>([]), coming = ref('');
  /** The last two who were read, so that going back and forth is quick; and how each was in the Avatar Editor when she came. */
  const inMemory = new Map<string, Person>(), marks = new Map<string, string>();
  const nameOf = (id: string) => kept.FIGURES.find((f: Card) => f.id === id)?.name ?? people.value.find((p) => p.id === id)?.name ?? 'She';
  let line: Promise<any> = Promise.resolve();
  /** One after the other: each waits until the one before is there. */
  const inTurn = <T>(what: string, fn: () => Promise<T>): Promise<T> => { const go = line.catch(() => {}).then(async () => { coming.value = what; try { return await fn(); } finally { coming.value = ''; } }); line = go; return go; };
  function remember(p: Person) { inMemory.delete(p.id); inMemory.set(p.id, p); for (const id of [...inMemory.keys()].slice(0, -2)) inMemory.delete(id); return p; }
  const tools = async () => { const [make, kit] = await Promise.all([import('./scene/who.js'), import('./stage/walkKit.js')]); return { ...make, ...kit }; };
  /** Somebody by id, ready to walk. */
  async function person(id = who.value.id): Promise<Person> {
    const had = inMemory.get(id); if (had) return remember(had); const t = await tools();
    if (kept.isFigure(id)) return remember(await t.figure(id, t) as Person);
    const bytes = await kept.fileOf(id); if (!bytes) throw new Error(`${nameOf(id)} isn’t kept here any more. Send her over from the Avatar Editor again.`);
    return remember(await t.character(bytes, nameOf(id), t) as Person);
  }
  async function be(p: { id: string; name: string; kind: 'figure' | 'own' }) {
    who.value = { id: p.id, name: p.name, kind: p.kind }; try { localStorage.setItem(WHO, p.id); } catch { /* it is only remembered */ }
    await changed();
  }
  /** One of those there are walks from now on. */
  const pick = (id: string) => inTurn(nameOf(id), async () => { const p = await person(id); await be(p); return { id: p.id, name: p.name }; });
  /** A character's file: she is kept with the last five and walks from now on. mark: how she was in the Avatar Editor then */
  const bring = (bytes: Uint8Array, fileName: string, { mark = null, picture = null }: { mark?: string | null; picture?: Blob | null } = {}) => inTurn(fileName.replace(/\.vrmxa$/i, ''), async () => {
    const t = await tools(), p = remember(await t.character(bytes, fileName, t) as Person); marks.set(p.id, mark ?? 'a file'); let note = '';
    try { people.value = await kept.keep({ id: p.id, name: p.name, bytes: p.bytes, picture } as any); } catch (e: any) { note = `${p.name} is here now, but couldn’t be kept for the next time: ${e?.message || e}`; }
    await be(p); return { id: p.id, name: p.name, note };
  });
  async function forget(id: string) { people.value = await kept.forget(id); inMemory.delete(id); marks.delete(id); if (who.value.id === id) await pick('spec'); }
  /** She was changed in the Avatar Editor since she came: as she is there now. Only while that is open there, and never by opening it; and somebody whose file was opened stays as in that file. */
  async function upToDate() {
    const there = avatar()?.person?.(); if (!there || who.value.kind !== 'own' || there.id !== who.value.id || coming.value || [there.mark, 'a file'].includes(marks.get(who.value.id)!)) return;
    const f = await avatar().personFile(); await bring(f.bytes, f.name, { mark: f.mark, picture: f.picture });
  }
  async function start() {
    people.value = await kept.all(); let was = null; try { was = localStorage.getItem(WHO); } catch { /* a page that may keep nothing */ }
    if (was && (kept.isFigure(was) || people.value.some((p) => p.id === was))) who.value = { id: was, name: nameOf(was), kind: kept.isFigure(was) ? 'figure' : 'own' };
  }
  const stop = kept.onChange((l: Card[]) => { people.value = l; });
  /** By a name that somebody wrote: hers who walks when there is none. → her id, or null */
  const byName = (name?: string) => { if (!name) return who.value.id; const all = [...kept.FIGURES, ...people.value] as Card[], n = name.trim().toLowerCase(); return (all.find((p) => p.id === name) ?? all.find((p) => p.name.toLowerCase() === n))?.id ?? null; };
  const names = () => [...kept.FIGURES, ...people.value].map((p: any) => p.name as string);
  return { who, people, coming, person, pick, bring, forget, upToDate, start, stop, byName, names };
}
