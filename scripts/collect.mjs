#!/usr/bin/env node
// Collects every source, scores keywords, groups duplicates and writes
// public/data/{actus,videos,status}.json. A failing source never stops the run.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, faviconFor, fetchText } from './lib/http.mjs';
import { fetchSourceFeed, entryToArticle, parseFeed, hashId } from './lib/rss.mjs';
import * as bsky from './lib/bluesky.mjs';
import * as yt from './lib/youtube.mjs';
import { compileTopics, annotate, groupDuplicates, markRelays } from './lib/score.mjs';
import { ItemArchive, publicItem } from './lib/archive.mjs';
import { enrichArticles, enrichLinkCards, resolveShortLinks, dropRepeatedImages } from './lib/enrich.mjs';
import { discoveredAccounts } from './lib/discover.mjs';
import { quality } from './lib/quality.mjs';
import { truncate } from './lib/text.mjs';
import { freshAndUnique, uniqueVideos, capTagVideos } from './lib/dedupe.mjs';
import { safeUrl, canonicalUrl } from '../public/url.js';
import { checkRun } from './lib/health.mjs';
import { packFeed } from '../public/pack.js';
import { HttpCache } from './lib/httpcache.mjs';
import { splitDocs } from './lib/suggested.mjs';
import { topicsForClient } from './lib/client-config.mjs';
import { compileScope, generalistOrigins, sourceMinScores, filterScope, compileRight, filterRight, isTagItem, compileTagVideos, tagVideoReason, limitAggregators } from './lib/scope.mjs';
import { ResolutionCache, cachedResolve, DAY, HOUR } from './lib/cache.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'data');
// Persistent resolutions (restored / saved by actions/cache between runs).
const CACHE_DIR = process.env.COLLECT_CACHE_DIR || path.join(ROOT, '.cache', 'collect');
const cache = new ResolutionCache(path.join(CACHE_DIR, 'resolutions.json'));
// Feeds of the previous run, not downloaded again when unchanged (see lib/httpcache.mjs).
const httpCache = new HttpCache(path.join(CACHE_DIR, 'feeds.json.gz'));
// Items published by the previous runs (see lib/archive.mjs).
const archive = new ItemArchive(path.join(CACHE_DIR, 'items.json'));

const readJson = async (p) => JSON.parse(await fs.readFile(path.join(ROOT, p), 'utf8'));

const status = [];
const report = (type, name, ok, info, extra) => {
  status.push({ type, name, ok, ...(ok ? { count: info, ...extra } : { error: String(info?.message || info) }) });
  const q = extra?.quality ? ` · image ${extra.quality.withImage} %, texte ${extra.quality.avgText} car.${extra.quality.undated ? `, ${extra.quality.undated} sans date` : ''}` : '';
  const line = ok ? `✔ ${type.padEnd(8)} ${name} (${info}${q})` : `✘ ${type.padEnd(8)} ${name} — ${info?.message || info}`;
  console.log(line);
};

// Directory of every working account, for the "Découvrir" tab.
const directory = new Map();
function register(entry) {
  if (!directory.has(entry.id)) directory.set(entry.id, { ...entry, avatar: safeUrl(entry.avatar), url: safeUrl(entry.url), description: truncate(entry.description || '', 200) });
}

async function collectMedia(media, type = 'rss') {
  const feedName = type === 'tech' ? 'tech' : 'actus';
  const results = await pool(media.map((src) => async () => {
    const feed = await fetchSourceFeed(src, { cache, httpCache });
    const source = { ...src, avatar: src.avatar || faviconFor(src.site || feed.feedUrl) };
    register({
      id: src.id, name: src.name, avatar: source.avatar, kind: 'media', feed: feedName,
      url: src.site || feed.feedUrl, handle: (src.site || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''),
      description: feed.description, suggested: !!src.suggested, category: src.category || (type === 'tech' ? 'Tech' : 'Médias'),
    });
    const items = feed.entries.filter((e) => e.link && e.title).map((e) => entryToArticle(e, source)).filter(Boolean)
      .map((it) => ({ ...it, _origin: `${type === 'tech' ? 'tech' : 'media'}:${src.id}` }));
    return { items, quality: quality(items) };
  }));
  const items = [];
  results.forEach((r, i) => {
    if (r.ok) { items.push(...r.value.items); report(type, media[i].name, true, r.value.items.length, { quality: r.value.quality }); }
    else report(type, media[i].name, false, r.error);
  });
  return items;
}

async function collectBluesky(cfg, settings) {
  const reposted = []; // { by, author }: who the followed accounts repost or quote
  const posts = [];
  const videos = [];
  const tech = [];
  let client;
  try {
    client = await bsky.createClient();
  } catch (err) {
    report('bluesky', 'connexion', false, err);
    client = await bsky.createClient({});
  }

  const accounts = await pool(cfg.accounts.map((acc) => async () => {
    // The profile (and the name → handle search) is remembered; a stale entry falls back
    // to a fresh resolution.
    const { resolved, result: items } = await cachedResolve(cache, `bsky:${acc.handle || acc.name}`,
      () => bsky.resolveAccount(client, acc),
      { ttlMs: 12 * HOUR, use: (r) => bsky.authorPosts(client, r, settings.bskyPostsPerAccount, { sinceMs: Date.now() - (acc.feed === 'tech' ? settings.techMaxAgeHours ?? 168 : settings.actusMaxAgeHours) * HOUR,
        onRepost: (author) => { if (!acc.suggested && !acc.generalist) reposted.push({ by: acc.name, author }); } }) });
    return { resolved, items };
  }), 4);
  accounts.forEach((r, i) => {
    const name = cfg.accounts[i].name;
    if (!r.ok) return report('bluesky', name, false, r.error);
    const { resolved, items } = r.value;
    const acc = cfg.accounts[i];
    const feedName = acc.feed === 'tech' ? 'tech' : 'actus';
    const target = feedName === 'tech' ? tech : posts;
    // The author's usual level of engagement (median of their fetched posts), so that a post is
    // compared to what this account normally gets, not to the bigger accounts.
    const levels = items.map((it) => (it.stats?.likes || 0) + 2 * (it.stats?.reposts || 0)).sort((a, b) => a - b);
    const base = levels.length >= 5 ? Math.round(levels[levels.length >> 1]) : null;
    for (const it of items) {
      if (base !== null && it.stats) it.stats.base = base;
      if (feedName === 'tech') it._topics = 'tech'; // its videos are ranked with the Tech keywords
      if (acc.suggested) it.source.suggested = true;
      it._origin = blueskyOrigin(acc);
      if (acc.sameAs) it._sameAs = acc.sameAs;
    }
    register({
      id: 'bsky:' + resolved.handle, name: resolved.displayName || acc.name, avatar: resolved.avatar, kind: 'bluesky',
      feed: feedName, url: `https://bsky.app/profile/${resolved.handle}`, handle: '@' + resolved.handle,
      description: resolved.description, suggested: !!acc.suggested, category: acc.category || (feedName === 'tech' ? 'Tech' : 'Personnalités'),
      ...(acc.generalist ? { generalist: true } : {}),
    });
    for (const it of items) if (it.kind === 'video') videos.push(it);
    // Every post (videos included) also appears in its text feed.
    for (const it of items) target.push({ ...it, kind: 'post' });
    report('bluesky', `${name} → @${resolved.handle}${resolved.verified ? ' ✓' : ''}`, true, items.length);
  });

  const searches = await pool(cfg.videoHashtags.map((tag) => () =>
    bsky.searchVideos(client, tag, { limit: settings.bskySearchLimit, sinceHours: settings.videosMaxAgeHours })), 3);
  searches.forEach((r, i) => {
    const tag = cfg.videoHashtags[i];
    if (!r.ok) return report('bsky-tag', tag, false, r.error);
    for (const it of r.value) { it.tag = tag; it._origin = `tag:${tag}`; }
    videos.push(...r.value);
    report('bsky-tag', tag, true, r.value.length);
  });
  return { posts, videos, tech, reposted, configured: new Set(cfg.accounts.map((a) => String(a.handle || '').toLowerCase()).filter(Boolean)) };
}

async function collectYouTube(channels) {
  const seen = new Set();
  const results = await pool(channels.map((ch) => async () => {
    // Channel id, avatar and description are remembered (no more channel page download).
    let items;
    const { resolved } = await cachedResolve(cache, `yt:${ch.channelId || ch.url}`, () => yt.resolveChannel(ch), {
      ttlMs: 7 * DAY,
      use: async (r) => {
        if (seen.has(r.id)) { items = []; return r; }
        items = await yt.channelVideos(ch, r);
        return r;
      },
    });
    if (seen.has(resolved.id)) return { dup: true, items: [] };
    seen.add(resolved.id);
    register({
      id: 'yt:' + resolved.id, name: ch.name, avatar: resolved.avatar, kind: 'youtube', feed: 'videos',
      url: `https://www.youtube.com/channel/${resolved.id}`, handle: 'YouTube',
      description: resolved.description, suggested: !!ch.suggested, category: ch.category || 'YouTube',
    });
    return { items };
  }), 4);
  const items = [];
  results.forEach((r, i) => {
    if (!r.ok) return report('youtube', channels[i].name, false, r.error);
    if (r.value.dup) return report('youtube', `${channels[i].name} (doublon de chaîne, ignoré)`, true, 0);
    for (const it of r.value.items) {
      it._origin = `yt:${channels[i].id}`;
      if (channels[i].category === 'Tech') it._topics = 'tech';
    }
    items.push(...r.value.items);
    report('youtube', channels[i].name, true, r.value.items.length);
  });
  return items;
}

async function collectTikTok(accounts) {
  // TikTok needs a self-hosted RSSHub: the public rsshub.app refuses collectors (HTTP 403).
  // Without an instance the accounts are simply not collected, rather than failing on every run.
  const instance = process.env.RSSHUB_BASE || accounts.find((a) => a.rsshub)?.rsshub;
  if (!instance) {
    if (accounts.length) console.log(`– tiktok   ${accounts.length} compte(s) ignoré(s) : aucune instance RSSHub (variable RSSHUB_BASE)`);
    return [];
  }
  const results = await pool(accounts.map((acc) => async () => {
    const base = (process.env.RSSHUB_BASE || acc.rsshub || instance).replace(/\/$/, '');
    const { text } = await fetchText(`${base}/tiktok/user/@${acc.user}`, { timeoutMs: 25000, retries: 1 });
    const feed = parseFeed(text);
    return feed.entries.map((e) => {
      const vid = /\/video\/(\d+)/.exec(e.link)?.[1];
      return {
        id: 't-' + (vid || hashId(e.link)),
        kind: 'video',
        platform: 'tiktok',
        source: { id: acc.id, name: acc.name, handle: acc.user, avatar: null, url: `https://www.tiktok.com/@${acc.user}`, ...(acc.suggested ? { suggested: true } : {}) },
        title: '',
        text: truncate(e.title || e.text, 300),
        url: e.link,
        image: e.image,
        video: vid ? { type: 'tiktok', src: vid, poster: e.image, aspect: 9 / 16 } : undefined,
        publishedAt: e.publishedAt,
      };
    }).filter((i) => i.video);
  }), 2);
  const items = [];
  results.forEach((r, i) => {
    if (!r.ok) return report('tiktok', accounts[i].name, false, r.error);
    const acc = accounts[i];
    register({ id: acc.id, name: acc.name, avatar: null, kind: 'tiktok', feed: 'videos', url: `https://www.tiktok.com/@${acc.user}`, handle: '@' + acc.user, suggested: !!acc.suggested, category: acc.category || 'TikTok' });
    for (const it of r.value) it._origin = `tiktok:${acc.id}`;
    items.push(...r.value);
    report('tiktok', accounts[i].name, true, r.value.length);
  });
  return items;
}

const blueskyOrigin = (acc) => `bsky:${acc.handle || acc.name}`;

/** Every config entry that may have produced an archived item (see ItemArchive.merge). */
function configuredOrigins(sources) {
  return new Set([
    ...sources.media.map((s) => `media:${s.id}`),
    ...(sources.tech || []).map((s) => `tech:${s.id}`),
    ...sources.bluesky.accounts.map(blueskyOrigin),
    ...sources.bluesky.videoHashtags.map((t) => `tag:${t}`),
    ...sources.youtube.map((c) => `yt:${c.id}`),
    ...(sources.tiktok || []).map((a) => `tiktok:${a.id}`),
  ]);
}

async function main() {
  await cache.load();
  cache.deletePrefix('short:'); // first version of the short links, failures cached 30 days
  await archive.load();
  await httpCache.load();
  const sources = await readJson('config/sources.json');
  const topicsCfg = await readJson('config/topics.json');
  const settings = sources.settings;
  const matchers = compileTopics(topicsCfg, 'actus');
  const techMatchers = compileTopics(topicsCfg, 'tech');

  const [articles, techArticles, bluesky, ytVideos, ttVideos] = await Promise.all([
    collectMedia(sources.media),
    collectMedia(sources.tech || [], 'tech'),
    collectBluesky(sources.bluesky, settings),
    collectYouTube(sources.youtube),
    collectTikTok(sources.tiktok || []),
  ]);

  // This run's items, plus the previous runs' ones still in the window; then duplicates out.
  const origins = configuredOrigins(sources);
  // Articles without picture: og:image of the page, shared budget for Actus + Tech.
  let pageBudget = settings.ogImageFetchesPerRun ?? 40;
  // Generalist sources (franceinfo, Le Monde, AFP…): only their political and social items.
  const scope = compileScope(topicsCfg.scope);
  const generalist = generalistOrigins(sources, blueskyOrigin);
  const minScores = sourceMinScores(sources);
  // Right-wing content (Bardella, le RN, CNews…, and blocked accounts): out of every source.
  const right = compileRight(topicsCfg.scope?.right);
  const tagVideos = compileTagVideos(topicsCfg.scope?.tagVideos);
  const build = async (feed, fresh, maxAgeHours, topicMatchers, { articles = false } = {}) => {
    let all = freshAndUnique(archive.merge(feed, fresh, { maxAgeHours, origins }), maxAgeHours);
    if (feed === 'videos') {
      const reasonOf = (i) => tagVideoReason(i, tagVideos, topicMatchers);
      const off = all.filter((i) => isTagItem(i) && reasonOf(i));
      if (off.length) {
        console.log(`Vidéos hashtag hors sujet : ${off.length} écartée(s), par exemple :`);
        for (const i of off.slice(0, 10)) console.log(`  [${reasonOf(i)}] ${i.source?.name} · ${(i.text || '').replace(/\s+/g, ' ').slice(0, 90)}`);
        all = all.filter((i) => !off.includes(i));
      }
      const n = all.length;
      all = capTagVideos(uniqueVideos(all), settings.tagVideosPerAccount ?? 3, isTagItem);
      if (all.length < n) console.log(`Vidéos : ${n - all.length} doublon(s) ou vidéo(s) hashtag en trop d'un même compte écartée(s)`);
    }
    const { kept: inScope, dropped } = feed === 'tech' ? { kept: all, dropped: [] } : filterScope(all, { scope, matchers, generalist, minScores });
    const { kept: items, dropped: rightDropped } = feed === 'tech' ? { kept: inScope, dropped: [] } : filterRight(inScope, { right, generalist });
    if (rightDropped.length) {
      console.log(`Droite ${feed} : ${rightDropped.length} élément(s) écarté(s), par exemple :`);
      for (const { item, reason } of rightDropped.slice(0, 15)) console.log(`  [${reason}] ${item.source?.name} · ${(item.title || item.text || '').replace(/\s+/g, ' ').slice(0, 90)}`);
    }
    if (dropped.length) {
      const n = all.filter((i) => generalist.has(i._origin)).length;
      console.log(`Hors sujet ${feed} : ${dropped.length}/${n} élément(s) de sources généralistes écarté(s), par exemple :`);
      for (const { item, reason } of dropped.slice(0, 10)) console.log(`  [${reason}] ${item.source?.name} · ${(item.title || item.text || '').slice(0, 90)}`);
    }
    if (articles) {
      const sl = await resolveShortLinks(items, { cache });
      if (sl.fetched || sl.fromCache) console.log(`Liens courts ${feed} : ${sl.resolved} résolu(s) (${sl.fetched} suivi(s), ${sl.fromCache} en cache)`);
      if (sl.failure) console.log(`  lien court non suivi, par exemple : ${sl.failure}`);
      const r = markRelays(items);
      if (r.relays || r.unmatched.length) console.log(`Relais ${feed} : ${r.relays} post(s) rattaché(s) à leur article (dont ${r.byTitle} par le titre)`);
      if (r.unmatched.length) {
        console.log(`Relais ${feed} : ${r.unmatched.length} lien(s) d'un média vers son propre site sans article correspondant, par exemple :`);
        for (const u of r.unmatched.slice(0, 8)) console.log(`  ${u}`);
      }
      const e = await enrichArticles(items, { cache, maxFetches: pageBudget });
      pageBudget = Math.max(0, pageBudget - e.fetched);
      const lc = await enrichLinkCards(items.filter((i) => !i.relayOf), { cache, maxFetches: Math.min(20, pageBudget) });
      pageBudget = Math.max(0, pageBudget - lc.fetched);
      if (lc.fetched || lc.fromCache) console.log(`Cartes de lien ${feed} : ${lc.found} titre(s) trouvé(s) (${lc.fetched} page(s) lue(s), ${lc.fromCache} en cache)`);
      const logos = dropRepeatedImages(items);
      if (logos) console.log(`Images ${feed} : ${logos} article(s) privés d'une image répétée (logo probable)`);
      const arts = items.filter((i) => i.kind === 'article');
      const withImage = arts.filter((i) => i.image).length;
      console.log(`Images ${feed} : ${withImage}/${arts.length} articles illustrés · og:image ${e.found} trouvée(s) (${e.fetched} page(s) lue(s), ${e.fromCache} en cache)`);
    }
    archive.set(feed, items);
    return items.map((i) => annotate(publicItem(i), i._topics === 'tech' ? techMatchers : topicMatchers));
  };
  const actusItems = await build('actus', [...articles, ...bluesky.posts], settings.actusMaxAgeHours, matchers, { articles: true });
  const allTech = await build('tech', [...techArticles, ...bluesky.tech], settings.techMaxAgeHours ?? 168, techMatchers, { articles: true });
  // Hacker News and Lobsters: only what carries a keyword, and a limited share of the feed.
  const aggregators = new Set((sources.tech || []).filter((s) => s.aggregator).map((s) => s.id));
  const techItems = limitAggregators(allTech, { ids: aggregators, share: settings.aggregatorShare });
  if (techItems.length < allTech.length) console.log(`Agrégateurs tech : ${allTech.length - techItems.length} élément(s) sans mot-clé ou en trop écarté(s), ${techItems.filter((i) => aggregators.has(i.source?.id)).length} gardé(s)`);
  const videoItems = await build('videos', [...bluesky.videos, ...ytVideos, ...ttVideos], settings.videosMaxAgeHours, matchers);
  const relayed = [...actusItems, ...techItems].filter((i) => i.relayOf).length;
  console.log(`Archive : ${archive.loaded ? 'reprise du run précédent' : 'première collecte (aucune archive)'} · ${relayed} post(s) Bluesky relayant un article du même média`);

  const health = checkRun(status, { actus: actusItems.length, tech: techItems.length, videos: videoItems.length }, settings);
  // A rejected run (network outage, API down) says nothing about a site having no feed:
  // its « discovery failed » marks are dropped so that every source is searched again next run.
  if (!health.ok) cache.deletePrefix('feedfail:');
  // Resolutions learned during this run are kept even if the run is then rejected.
  await cache.save().catch((err) => console.warn(`Cache de résolutions non sauvegardé : ${err.message}`));
  await httpCache.save().catch((err) => console.warn(`Cache des flux non sauvegardé : ${err.message}`));
  console.log(`Flux : ${httpCache.stats.unchanged} inchangé(s) depuis la dernière collecte, ${httpCache.stats.full} téléchargé(s)`);
  await archive.save().catch((err) => console.warn(`Archive des éléments non sauvegardée : ${err.message}`));
  console.log(`Cache de résolutions : ${cache.stats.hits} utilisés, ${cache.stats.misses} résolus, ${cache.stats.fallbacks} périmés`);

  // Refuse to publish a mostly-failed run: exiting non-zero keeps the previous deployment.
  if (!health.ok) {
    const failedN = status.filter((s) => !s.ok).length;
    console.error(`\nCollecte jugée défaillante (${failedN}/${status.length} sources en échec) : ${health.reasons.join(' ; ')}.`);
    console.error('Aucune donnée écrite : le déploiement précédent est conservé.');
    process.exit(2);
  }

  const meta = {
    generatedAt: new Date().toISOString(),
    scoreCap: topicsCfg.scoreCap,
  };

  await fs.mkdir(OUT, { recursive: true });
  const { main, suggested } = splitDocs({
    actus: { ...meta, halfLifeHours: topicsCfg.halfLifeHours.actus, entries: groupDuplicates(actusItems, topicsCfg.dedup) },
    tech: { ...meta, halfLifeHours: topicsCfg.halfLifeHours.tech ?? 24, entries: groupDuplicates(techItems, topicsCfg.dedup) },
    videos: { ...meta, halfLifeHours: topicsCfg.halfLifeHours.videos, entries: videoItems },
  });
  const writeDoc = (name, doc) => fs.writeFile(path.join(OUT, `${name}.json`), JSON.stringify(doc));
  for (const [feed, doc] of Object.entries(main)) await writeDoc(feed, packFeed(doc));
  await writeDoc('suggested', { generatedAt: meta.generatedAt, ...Object.fromEntries(Object.entries(suggested).map(([feed, doc]) => [feed, packFeed(doc)])) });
  // Last activity per account, for the Découvrir tab.
  const lastPost = new Map();
  for (const it of [...actusItems, ...techItems, ...videoItems]) {
    const prev = lastPost.get(it.source.id);
    if (!prev || Date.parse(it.publishedAt) > Date.parse(prev.publishedAt)) lastPost.set(it.source.id, it);
  }
  // Accounts reposted or quoted by at least 2 followed accounts (kept apart from `accounts`: they are
  // not collected, only offered in Découvrir).
  const configured = new Set([...bluesky.configured, ...[...directory.values()].map((a) => String(a.handle || '').replace(/^@/, '').toLowerCase())]);
  const discovered = discoveredAccounts(bluesky.reposted, { exclude: configured });
  // « Voir plus » in Découvrir: the accounts relayed by a single followed account (most recent signal kept).
  const shown = new Set(discovered.map((a) => a.id));
  const moreDiscovered = discoveredAccounts(bluesky.reposted, { exclude: configured, minBy: 1, max: 60 }).filter((a) => !shown.has(a.id));
  console.log(`Découverte : ${bluesky.reposted.length} repost(s) ou citation(s) relevé(s), ${discovered.length} compte(s) relayé(s) par au moins 2 abonnements, ${moreDiscovered.length} de plus par 1`);
  const accounts = [...directory.values()].map((a) => {
    const last = lastPost.get(a.id);
    return { ...a, lastTitle: last ? truncate(last.title || last.text || '', 140) : '', lastAt: last?.publishedAt || null };
  });
  await fs.writeFile(path.join(OUT, 'accounts.json'), JSON.stringify({ generatedAt: meta.generatedAt, accounts, discovered, moreDiscovered }));
  await fs.writeFile(path.join(OUT, 'topics.json'), JSON.stringify(topicsForClient(topicsCfg, settings)));
  await fs.writeFile(path.join(OUT, 'status.json'), JSON.stringify({ generatedAt: meta.generatedAt, sources: status }, null, 2));

  const failed = status.filter((s) => !s.ok).length;
  console.log(`\nActus : ${actusItems.length} éléments · Tech : ${techItems.length} · Vidéos : ${videoItems.length} · Sources en échec : ${failed}/${status.length}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
