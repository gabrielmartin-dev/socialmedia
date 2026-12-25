// « Mots masqués » (Paramètres): posts and articles carrying one of these words are left out of
// the feeds and Vidéos, for a day, a week or for good. Pure functions; the list
// ([{ w, until }], until = ms or null for good) lives on the phone (see app/store.js).

import { normalize, escapeRegex } from './norm.js';
import { matchText } from './topics.js';

export const MUTED_KEY = 'mutedWords';
export const MUTED_MAX = 100;
const DAY = 24 * 3600e3;
export const DURATIONS = { day: { label: '1 jour', ms: DAY }, week: { label: '1 semaine', ms: 7 * DAY }, always: { label: 'Toujours', ms: null } };

const clean = (w) => String(w ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
const sameWord = (a, b) => normalize(a) === normalize(b);

/** Keeps the valid entries that have not expired. */
export function sanitizeMuted(list, now = Date.now()) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((m) => m && typeof m.w === 'string' && clean(m.w).length >= 2 && (m.until == null || (Number.isFinite(m.until) && m.until > now)))
    .map((m) => ({ w: clean(m.w), until: m.until ?? null }))
    .slice(0, MUTED_MAX);
}

/** The list with `word` added (or its duration changed), or null when the word is too short. */
export function addMuted(list, word, duration = 'always', now = Date.now()) {
  const w = clean(word);
  if (normalize(w).replace(/[^\p{L}\p{N}]/gu, '').length < 2) return null;
  const ms = DURATIONS[duration]?.ms ?? null;
  return [{ w, until: ms ? now + ms : null }, ...list.filter((m) => !sameWord(m.w, w))].slice(0, MUTED_MAX);
}

export const removeMuted = (list, word) => list.filter((m) => !sameWord(m.w, word));

/**
 * (item) → true when it carries a muted word: whole words, accents and case ignored, plural
 * accepted (« grève » also mutes « grèves »). An entry stops counting when it expires.
 */
export function mutedTest(list) {
  const words = list.map((m) => ({
    until: m.until,
    re: new RegExp(`(?<![a-z0-9])${escapeRegex(normalize(m.w)).replace(/\s+/g, '[\\s-]+')}(?:s|x)?(?![a-z0-9])`),
  }));
  if (!words.length) return () => false;
  return (item, now = Date.now()) => {
    const active = words.filter((x) => x.until == null || x.until > now);
    if (!active.length) return false;
    const text = normalize(matchText(item));
    return active.some((x) => x.re.test(text));
  };
}

/** « Toujours », « Encore 6 jours », « Encore 5 h ». */
export function mutedNote(m, now = Date.now()) {
  if (m.until == null) return 'Toujours';
  const h = Math.max(1, Math.round((m.until - now) / 3600e3));
  return h < 36 ? `Encore ${h} h` : `Encore ${Math.round(h / 24)} jours`;
}
