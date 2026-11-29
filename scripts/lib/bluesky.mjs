// Bluesky (AT Protocol) client: public AppView by default, authenticated
// session when BSKY_IDENTIFIER / BSKY_APP_PASSWORD are set (free app password),
// which is needed for post search on some periods/regions.

import { fetchJson } from './http.mjs';
import { normalize } from './text.mjs';
import { postToItem, isChatter } from '../../public/bskypost.js';

// Post conversion (media, quotes, link segments) is shared with the browser.
export { postToItem, textSegments, rkey } from '../../public/bskypost.js';

const PUBLIC = 'https://public.api.bsky.app/xrpc';
// The public alias answers 403 to post search; the AppView itself serves it without a session.
const APPVIEW = 'https://api.bsky.app/xrpc';
const APPVIEW_ONLY = new Set(['app.bsky.feed.searchPosts']);

export async function createClient(env = process.env) {
  let base = PUBLIC;
  let headers = {};
  let authenticated = false;
  if (env.BSKY_IDENTIFIER && env.BSKY_APP_PASSWORD) {
    const service = (env.BSKY_SERVICE || 'https://bsky.social').replace(/\/$/, '');
    const res = await fetch(`${service}/xrpc/com.atproto.server.createSession`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: env.BSKY_IDENTIFIER, password: env.BSKY_APP_PASSWORD }),
    });
    if (!res.ok) throw new Error(`Bluesky login failed: HTTP ${res.status}`);
    const session = await res.json();
    base = `${service}/xrpc`;
    headers = { Authorization: `Bearer ${session.accessJwt}` };
    authenticated = true;
  }

  const call = (method, params) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      for (const val of [].concat(v)) if (val != null) qs.append(k, String(val));
    }
    const host = !authenticated && APPVIEW_ONLY.has(method) ? APPVIEW : base;
    return fetchJson(`${host}/${method}?${qs}`, { headers });
  };

  return { call, authenticated };
}

const isVerified = (actor) => actor?.verification?.verifiedStatus === 'valid';

/** Find an account from its display name. Exact (accent-insensitive) match only. */
export async function resolveAccount(client, account) {
  if (account.handle) {
    const p = await client.call('app.bsky.actor.getProfile', { actor: account.handle });
    return { handle: p.handle, did: p.did, displayName: p.displayName || p.handle, avatar: p.avatar || null, verified: isVerified(p), description: p.description || '' };
  }
  const { actors = [] } = await client.call('app.bsky.actor.searchActors', { q: account.name, limit: 10 });
  const target = normalize(account.name).replace(/[^a-z0-9]/g, '');
  const candidates = actors.filter((a) => normalize(a.displayName || '').replace(/[^a-z0-9]/g, '') === target);
  if (!candidates.length) throw new Error(`Aucun compte Bluesky nommé exactement « ${account.name} »`);
  candidates.sort((a, b) => Number(isVerified(b)) - Number(isVerified(a)));
  const a = candidates[0];
  return { handle: a.handle, did: a.did, displayName: a.displayName, avatar: a.avatar || null, verified: isVerified(a), description: a.description || '' };
}

/**
 * The account's last `limit` own posts. Reposts are dropped, so an account that reposts a lot
 * would keep almost nothing from one page: up to `maxPages` pages are read to reach `limit`,
 * stopping at the first page that reaches back before `sinceMs`.
 */
export async function authorPosts(client, account, limit = 30, { maxPages = 3, sinceMs = 0, onRepost } = {}) {
  const out = [];
  let cursor;
  for (let page = 0; page < maxPages && out.length < limit; page++) {
    const { feed = [], cursor: next } = await client.call('app.bsky.feed.getAuthorFeed', {
      actor: account.did || account.handle,
      limit,
      filter: 'posts_no_replies',
      cursor,
    });
    for (const f of feed) {
      if (f.reason) { // drop reposts, but tell who was reposted (discovery of accounts)
        if (f.post?.author) onRepost?.(f.post.author);
        continue;
      }
      const item = postToItem(f.post);
      if (item.quote?.handle) onRepost?.({ handle: item.quote.handle, displayName: item.quote.name, avatar: item.quote.avatar });
      if (isChatter(item)) continue; // « @x pourriez-vous me suivre en DM ? » : no information
      item.source.verified = account.verified || undefined;
      out.push(item);
    }
    if (!next || !feed.length) break;
    // Older pages would be outside the collection window anyway.
    const oldest = Math.min(...feed.map((f) => Date.parse(f.post?.indexedAt || f.post?.record?.createdAt) || Infinity));
    if (sinceMs && oldest < sinceMs) break;
    cursor = next;
  }
  return out.slice(0, limit);
}

/** Search recent posts for a hashtag/term and keep only the ones with a video. */
export async function searchVideos(client, query, { limit = 100, sinceHours = 72 } = {}) {
  // Without a session the AppView rejects `since` (HTTP 400): the collector drops old posts anyway.
  const since = client.authenticated ? new Date(Date.now() - sinceHours * 3600e3).toISOString() : undefined;
  const { posts = [] } = await client.call('app.bsky.feed.searchPosts', { q: query, sort: 'latest', limit, since });
  // Hashtags exist in every language: keep French posts and posts with no language declared.
  const french = (p) => { const l = p.record?.langs; return !Array.isArray(l) || !l.length || l.some((x) => String(x).toLowerCase().startsWith('fr')); };
  return posts.filter(french).map((p) => postToItem(p)).filter((i) => i.kind === 'video');
}

