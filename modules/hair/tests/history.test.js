// The undo list (src/core/history.js): steps by name, at most `max`, and held to a size in all (locks made meshes,
// H2-29, make big snapshots), never below `least`.
import { describe, it, expect } from 'vitest';
import { createHistory } from '../src/core/history.js';

describe('the undo list', () => {
  it('drops its oldest steps past its size in all, keeping at least `least`, and undoes and redoes the rest', () => {
    const big = (i) => ({ i, pad: 'x'.repeat(1000) });
    const h = createHistory(big(0), { max: 200, maxChars: 5000, least: 2 });
    for (let i = 1; i <= 10; i++) h.commit(big(i), `Step ${i}`);
    expect(h.size).toBe(4); // about 1 kB each: 4 fit in 5000 characters
    for (let i = 0; i < 4; i++) expect(h.undo()).toBeTruthy();
    expect(h.undo()).toBeNull();
    expect(h.redo().i).toBe(7);
    const s = createHistory(big(0), { max: 200, maxChars: 10, least: 3 });
    for (let i = 1; i <= 6; i++) s.commit(big(i), `Step ${i}`);
    expect(s.size).toBe(3);
  });
});
