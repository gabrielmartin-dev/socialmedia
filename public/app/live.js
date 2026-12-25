// Data loading: the collected JSON, then Bluesky accounts followed from the app ("live"),
// which are merged in the background as they arrive.

import { mergeIntoTail } from '../rank.js';
import { authorPosts } from '../bsky.js';
import { compileTopics, matchKeywords, matchText } from '../topics.js';
import { unpackFeed, withSuggested } from '../pack.js';
import { pool } from '../pool.js';
import { $ } from './dom.js';
import { state, itemVisible, rankOpts, inTopicFilter } from './store.js';
import { renderFeed, appendFeed } from './feed.js';

const LIVE_TIMEOUT_MS = 8000;
const LIVE_CONCURRENCY = 4;
// Used only when topics.json predates the exported `settings` (cached old data).
const DEFAULT_MAX_AGE_HOURS = { actus: 72, tech: 168, videos: 168 };

const TIMEOUT_MS = 20_000; // a file that takes longer is given up (the previous data stays)
const BOOT_TIMEOUT_MS = 60_000; // at launch nothing waits for it once the cached data is shown
/** How long the launch waits for the network before showing the data of the previous visit. */
const BOOT_WAIT_MS = 1200;

const FEEDS = ['actus', 'tech', 'videos'];
const FILES = [...FEEDS, 'status', 'accounts', 'topics'];

// suggested.json (posts of the accounts only suggested) is only fetched when it is of use.
let wantSuggested = false;
const needsSuggested = () => wantSuggested || !!state.data.suggested
  // Any account followed by hand, except the ones fetched live from Bluesky, may be a suggested one.
  || [...state.follows.followed].some((id) => !state.follows.live[id]);

function unpackAll(files) {
  const { suggested, ...data } = files;
  for (const k of FEEDS) data[k] = unpackFeed(data[k]);
  if (suggested) data.suggested = Object.fromEntries(FEEDS.map((k) => [k, unpackFeed(suggested[k])]));
  return withAllSuggested(data);
}

function withAllSuggested(data) {
  if (data.suggested) for (const k of FEEDS) data[k] = withSuggested(data[k], data.suggested[k]);
  return data;
}

async function readFiles(names, read) {
  const docs = await Promise.all(names.map((n) => read(n).catch(() => null)));
  return Object.fromEntries(names.map((n, i) => [n, docs[i] ?? null]));
}

// 'no-cache' = conditional revalidation (ETag → 304 from GitHub Pages) instead of a full download.
async function fetchJson(name, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`data/${name}.json`, { cache: 'no-cache', signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } finally {
    clearTimeout(timer);
  }
}

const wantedFiles = () => (needsSuggested() ? [...FILES, 'suggested'] : FILES);

/** Fetches every data file. A file that cannot be fetched is null (never an error). */
export async function fetchData({ timeoutMs = TIMEOUT_MS } = {}) {
  return unpackAll(await readFiles(wantedFiles(), (n) => fetchJson(n, timeoutMs)));
}

/** Makes `data` the displayed data. A file missing from it (offline) keeps its previous value. */
export function applyData(data) {
  const next = {};
  for (const k of Object.keys(state.data)) next[k] = data[k] ?? state.data[k];
  state.data = withAllSuggested(next);
  state.accounts = new Map((next.accounts?.accounts || []).map((a) => [a.id, a]));
}

export async function loadData() {
  applyData(await fetchData());
}

/** Loads the posts of the suggested accounts, once (Découvrir, a profile, a new follow). True when they have just arrived. */
let loadingSuggested = null;
export function ensureSuggested() {
  wantSuggested = true;
  if (state.data.suggested) return Promise.resolve(false);
  loadingSuggested ??= fetchJson('suggested', TIMEOUT_MS).catch(() => null).then((doc) => {
    loadingSuggested = null;
    if (!doc || state.data.suggested) return false;
    applyData({ suggested: Object.fromEntries(FEEDS.map((k) => [k, unpackFeed(doc[k])])) });
    return true;
  });
  return loadingSuggested;
}

// ---------- Launch ----------

// The service worker keeps the last good data under these names (see sw.js).
const dataPath = (name) => new URL(`data/${name}.json`, location.href).pathname;

async function openDataCache() {
  try {
    if (!(await caches.has('data'))) return null;
    const cache = await caches.open('data');
    return (await cache.match(dataPath('actus'))) ? cache : null;
  } catch { return null; } // no Cache Storage (private mode, plain http)
}

/**
 * First data of the launch. The network gets a short head start; when it is slower than that,
 * the data of the previous visit is shown at once and `onLate(data)` receives the new one
 * when it arrives (what is on screen is never replaced by itself: see fresh.js).
 */
export async function loadFirstData(onLate) {
  const network = fetchData({ timeoutMs: BOOT_TIMEOUT_MS });
  const cache = await openDataCache();
  if (cache) {
    const first = await Promise.race([network, new Promise((r) => setTimeout(r, BOOT_WAIT_MS, null))]);
    if (!first || !FEEDS.some((k) => first[k])) {
      applyData(unpackAll(await readFiles(wantedFiles(), async (n) => (await cache.match(dataPath(n)))?.json())));
      network.then(onLate);
      return;
    }
  }
  applyData(await network);
}

/** Freshness window (ms) of a feed: the collector's setting, exported in topics.json. */
export const maxAgeMs = (feed, topics = state.data.topics) =>
  (topics?.settings?.[`${feed}MaxAgeHours`] ?? DEFAULT_MAX_AGE_HOURS[feed]) * 3600e3;

/** The feed a followed live account belongs to (search results are Actus). */
export const liveFeedOf = (id) => (state.follows.live[id]?.feed === 'tech' ? 'tech' : 'actus');

/**
 * Score and sort one account's posts into the feeds. Each feed uses its own topics (an
 * account followed in Tech is scored with the Tech keywords); videos use the Actus
 * topics, like the collector does.
 */
export function classifyLive(id, posts, topics, now = Date.now()) {
  const feed = liveFeedOf(id);
  const matchers = { actus: compileTopics(topics, 'actus'), tech: compileTopics(topics, 'tech') };
  const out = { actus: [], tech: [], videos: [] };
  for (const p of posts) {
    const age = now - Date.parse(p.publishedAt);
    if (age < maxAgeMs(feed, topics)) out[feed].push({ ...p, keywords: matchKeywords(matchText(p), matchers[feed]) });
    if (p.video?.type === 'hls' && age < maxAgeMs('videos', topics)) {
      out.videos.push({ ...p, kind: 'video', keywords: matchKeywords(matchText(p), matchers.actus) });
    }
  }
  return out;
}

const liveByAccount = new Map(); // id -> { actus, tech, videos } (kept when a later request fails)
let liveSeq = 0;

function publishLive() {
  const live = { actus: [], tech: [], videos: [] };
  for (const c of liveByAccount.values()) for (const k of Object.keys(live)) live[k].push(...c[k]);
  state.live = live;
}

/**
 * Fetch posts of Bluesky accounts followed from search (not collected by GitHub), in the
 * background: the collected data is already on screen. Each account is merged as it
 * arrives, without reshuffling what the user is looking at (see integrateLive).
 */
export async function loadLive() {
  const seq = ++liveSeq;
  const ids = Object.keys(state.follows.live).filter((id) => state.follows.followed.has(id) && !state.accounts.has(id));
  for (const id of [...liveByAccount.keys()]) if (!ids.includes(id)) liveByAccount.delete(id);
  await pool(ids.map((id) => async () => {
    const posts = await authorPosts(id.slice(5), 25, { timeoutMs: LIVE_TIMEOUT_MS });
    if (seq !== liveSeq) return; // a newer loadLive superseded this one
    const classified = classifyLive(id, posts, state.data.topics);
    const prev = liveByAccount.get(id);
    liveByAccount.set(id, classified);
    publishLive();
    const fresh = {};
    for (const k of Object.keys(classified)) {
      const known = new Set((prev?.[k] || []).map((p) => p.id));
      fresh[k] = classified[k].filter((p) => !known.has(p.id));
    }
    integrateLive(fresh);
  }), LIVE_CONCURRENCY);
}

/**
 * Merge freshly arrived live posts ({ actus, tech, videos }) into the feeds already on
 * screen without moving anything the user can see: they are ranked together with the
 * not-yet-rendered tail only.
 */
function integrateLive(fresh) {
  const mergeTail = (target, dataset, entries, key) => {
    const wanted = entries.filter((e) => itemVisible(e) && (!key || inTopicFilter(key, e)));
    const merged = mergeIntoTail(target.ranked, target.rendered, wanted, rankOpts(dataset), state.hidden);
    if (!merged) return false;
    target.ranked = merged;
    return true;
  };
  for (const key of ['actus', 'tech']) {
    const feed = state.feeds[key];
    if (!fresh[key]?.length || feed.dirty || !state.data[key]) continue;
    if (!feed.ranked.length) renderFeed(key); // empty screen: nothing to disturb
    else if (mergeTail(feed, state.data[key], fresh[key], key)) {
      const sentinel = $(`#${key}-sentinel`);
      if (feed.rendered < feed.ranked.length && sentinel.getBoundingClientRect().top < window.innerHeight + 800) appendFeed(key);
    }
  }
  if (fresh.videos?.length && state.reels.built && state.data.videos) mergeTail(state.reels, state.data.videos, fresh.videos);
}
