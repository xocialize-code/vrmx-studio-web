// Searching the Help tab's topics (H2-30): every word of the query must be found in a topic's title, keywords or text
// (as the start of a word there); a title match ranks first, keywords next, then the text. An empty query lists every
// topic in its order. Plain JS, no DOM.

const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
const wordsOf = (s) => fold(s).split(/[^a-z0-9⌘]+/).filter(Boolean);

/**
 * The topics matching `query`, best first. → [{ topic, score }]
 * @param {Array<{ title: string, words?: string, body?: string[] }>} topics
 * @param {string} query
 */
export function searchTopics(topics, query) {
  const q = wordsOf(query);
  if (!q.length) return topics.map((topic) => ({ topic, score: 0 }));
  const out = [];
  topics.forEach((topic, order) => {
    const title = wordsOf(topic.title), words = wordsOf(topic.words), body = wordsOf((topic.body || []).join(' '));
    let score = 0;
    for (const w of q) {
      const hit = (list) => list.some((x) => x.startsWith(w));
      if (hit(title)) score += 3;
      else if (hit(words)) score += 2;
      else if (hit(body)) score += 1;
      else return; // every word must be found
    }
    out.push({ topic, score: score - order * 1e-3 });
  });
  return out.sort((a, b) => b.score - a.score);
}
