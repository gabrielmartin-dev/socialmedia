// « Affaires suivies »: a story followed over days or weeks. The articles that match it are kept on
// the phone, so that they stay in its page after they have left the 72 h of the feed.
// Pure functions; the list lives in localStorage (see app/dossiers.js):
//   { id, title, terms: [{ t, w }], seeds: [titles], items: [article + addedAt], createdAt, seenAt }

import { truncate } from './norm.js';
import { tokens, jaccard } from './similar.js';
import { groupLead } from './paywall.js';

export const DOSSIERS_KEY = 'dossiers';
export const DOSSIERS_MAX = 20;
export const DOSSIER_ITEMS_MAX = 60;
const TERMS = 5;       // distinctive words kept per story
const KEY_TERMS = 2;   // … of which at least one must be in an article
const SIMILARITY = 0.34; // same threshold as the groups of the feed

// Common in titles whatever the story: never one of its words (« président » also covers
// « présidentielle », cut to the same stem: too broad on its own).
const GENERIC = new Set(tokens(`an ans jour journée mois semaine année homme femme personne gens pays monde france français
  nouveau nouvelle nouveaux grand grande premier première dernier dernière fois fin début mort vie
  annonce appelle demande dénonce accuse affirme assure explique raconte veut voici pourquoi comment retour
  gouvernement ministre président vidéo enquête reportage analyse tribune entretien says new first year`, { stem: true }));

const itemsOf = (entry) => (entry.kind === 'group' ? entry.items : [entry]);
const stems = (s) => new Set(tokens(s, { stem: true }));

/** The word of `titles` behind a stem, as written (« Lisieux » for « lisieux »). */
function wordOf(stem, titles) {
  for (const title of titles) {
    for (const w of title.split(/[^\p{L}\p{N}]+/u)) if (tokens(w, { stem: true })[0] === stem) return w;
  }
  return stem;
}

/** Written with a capital in the middle of a title (Lisieux, Hanouna), not only as its first word. */
function isName(stem, titles) {
  return titles.some((title) => title.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    .some((w, i) => i > 0 && /^\p{Lu}\p{Ll}/u.test(w) && tokens(w, { stem: true })[0] === stem));
}

/**
 * The words that tell the story apart: names first, rare among all the `titles` loaded, and that
 * come back along with another word of the story (« Lisieux » … « raciste »). For a group, only
 * words shared by two of its articles. Numbers are too ambiguous.
 */
function termsOf(seeds, titles) {
  const own = seeds.map(stems);
  const corpus = [...new Set([...titles, ...seeds])].map(stems);
  const plain = [...new Set(own.flatMap((s) => [...s]))].filter((t) => !/^\d+$/.test(t));
  const telling = plain.filter((t) => !GENERIC.has(t));
  const all = telling.length >= KEY_TERMS ? telling : plain;
  const shared = all.filter((t) => own.filter((s) => s.has(t)).length >= 2);
  const words = shared.length >= KEY_TERMS ? shared : all;
  const weight = (t) => {
    const having = corpus.filter((s) => s.has(t));
    // Its own titles count too when nothing else has come out about it yet, but very little.
    const together = having.filter((s) => words.some((o) => o !== t && s.has(o))).length - own.filter((s) => s.has(t)).length;
    return Math.log((corpus.length + 1) / having.length) * Math.log(1.2 + Math.max(0, together)) * (isName(t, seeds) ? 3 : 1);
  };
  return words.map((t) => ({ t, x: weight(t) }))
    .sort((a, b) => b.x - a.x || b.t.length - a.t.length)
    .slice(0, TERMS)
    .map(({ t }) => ({ t, w: wordOf(t, seeds) }));
}

/** What is kept of an article: enough for its card. */
function slim(item, addedAt) {
  const { id, kind, platform, source, title, url, image, publishedAt, paywall, keywords } = item;
  return { id, kind, platform, source, title, text: truncate(item.text || '', 240), url, image, publishedAt, ...(paywall !== undefined ? { paywall } : {}), keywords: keywords || [], addedAt };
}

/** The story of an article or a group. `titles`: every title loaded, to know which words are rare. */
export function createDossier(entry, titles, now = Date.now()) {
  const items = itemsOf(entry);
  const seeds = items.map((i) => i.title).filter(Boolean).slice(0, 8);
  const lead = groupLead(items);
  return { id: `d-${lead.id}`, title: lead.title, terms: termsOf(seeds, titles), seeds, items: items.map((i) => slim(i, now)), createdAt: now, seenAt: now };
}

/** Does this article belong to the story? A title close to one of the first ones, or two of its words. */
export function matches(dossier, item) {
  const title = stems(item.title || '');
  if (dossier.seeds.some((s) => jaccard(stems(s), title) >= SIMILARITY)) return true;
  const all = new Set([...title, ...stems(item.text || '')]);
  const hits = dossier.terms.map((x) => all.has(x.t));
  return hits.slice(0, KEY_TERMS).some(Boolean) && hits.filter(Boolean).length >= 2;
}

const newestFirst = (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);

/** Adds the new matching `articles` to each story. Returns the same array when nothing is new. */
export function updateDossiers(list, articles, now = Date.now()) {
  let changed = false;
  const next = list.map((d) => {
    const known = new Set(d.items.flatMap((i) => [i.id, i.url]));
    const found = articles.filter((a) => a.kind === 'article' && !known.has(a.id) && !known.has(a.url) && matches(d, a));
    // Already full: an older article would be dropped at once, and found again each time.
    const items = [...d.items, ...found.map((a) => slim(a, now))].sort(newestFirst).slice(0, DOSSIER_ITEMS_MAX);
    if (!found.length || !items.some((i) => !known.has(i.id))) return d;
    changed = true;
    return { ...d, items };
  });
  return changed ? next : list;
}

export const newCount = (d) => d.items.filter((i) => i.addedAt > d.seenAt).length;

/** The followed story an entry is already in, if any. */
export function dossierOf(list, entry) {
  const ids = new Set(itemsOf(entry).map((i) => i.id));
  return list.find((d) => d.items.some((i) => ids.has(i.id))) || null;
}

/** Keeps only plausible stories (corrupted storage or backup). */
export function sanitizeDossiers(list) {
  if (!Array.isArray(list)) return [];
  const okItem = (i) => i && typeof i.id === 'string' && typeof i.url === 'string' && typeof i.title === 'string' && typeof i.source?.id === 'string';
  return list
    .filter((d) => d && typeof d.id === 'string' && typeof d.title === 'string' && Array.isArray(d.items) && Array.isArray(d.terms) && Array.isArray(d.seeds))
    .map((d) => ({
      ...d,
      items: d.items.filter(okItem).slice(0, DOSSIER_ITEMS_MAX),
      terms: d.terms.filter((x) => typeof x?.t === 'string' && typeof x?.w === 'string'),
      seeds: d.seeds.filter((s) => typeof s === 'string'),
      seenAt: Number(d.seenAt) || 0,
    }))
    .filter((d) => d.items.length)
    .slice(0, DOSSIERS_MAX);
}

/** « Aujourd’hui », « Hier », « mardi 22 décembre »: headings of the page. */
export function dayLabel(iso, now = new Date()) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Sans date';
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / (24 * 3600e3));
  if (diff <= 0) return 'Aujourd’hui';
  if (diff === 1) return 'Hier';
  const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return label[0].toUpperCase() + label.slice(1);
}

