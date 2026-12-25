// « L'essentiel du jour »: the stories covered by the most outlets in the last 24 h, taken from
// the « N médias en parlent » groups of the feed. Pure functions (the card: app/essentiel.js).

export const ESSENTIEL_KEY = 'essentiel';
const WINDOW_MS = 24 * 3600e3;

const outlets = (e) => new Set(e.items.map((i) => i.source?.id)).size;
const newest = (e) => Math.max(...e.items.map((i) => Date.parse(i.publishedAt) || 0));

/** Up to `max` groups, the most covered first; [] when there are fewer than `min` (a slow day). */
export function pickEssentiel(entries, { now = Date.now(), max = 5, min = 3 } = {}) {
  const stories = entries
    .filter((e) => e.kind === 'group' && now - newest(e) < WINDOW_MS)
    .sort((a, b) => outlets(b) - outlets(a) || newest(b) - newest(a))
    .slice(0, max);
  return stories.length >= min ? stories : [];
}

/** The day on the phone (« 2026-12-25 »): the card closed today comes back tomorrow. */
export function dayKey(now = new Date()) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
