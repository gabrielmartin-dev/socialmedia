import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { HttpCache, FULL_FETCH_MS } from '../scripts/lib/httpcache.mjs';
import { fetchText } from '../scripts/lib/http.mjs';

const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'tl-http-')), 'feeds.json.gz');

test('an unchanged feed is not downloaded again, across runs, and is asked in full after 12 h', async () => {
  const realFetch = globalThis.fetch;
  let now = 1e12;
  const asked = [];
  // A server that knows ETags.
  globalThis.fetch = async (url, { headers }) => {
    asked.push(headers['If-None-Match'] ?? null);
    if (headers['If-None-Match'] === '"v1"') return new Response(null, { status: 304 });
    return new Response('<rss/>', { status: 200, headers: { etag: '"v1"', 'content-type': 'text/xml' } });
  };
  try {
    const first = new HttpCache(file, { now: () => now });
    assert.equal((await fetchText('https://x/feed', { httpCache: first })).text, '<rss/>');
    await first.save();

    now += 3600e3;
    const second = await new HttpCache(file, { now: () => now }).load();
    const again = await fetchText('https://x/feed', { httpCache: second });
    assert.equal(again.text, '<rss/>');
    assert.equal(again.contentType, 'text/xml');
    assert.deepEqual(second.stats, { unchanged: 1, full: 0 });

    now += FULL_FETCH_MS;
    await fetchText('https://x/feed', { httpCache: second });
    assert.deepEqual(asked, [null, '"v1"', null]);
  } finally { globalThis.fetch = realFetch; }
});

test('without validators nothing is kept, a corrupt file is an empty cache, a 304 without cache is an error', async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('ok', { status: 200 });
    const cache = new HttpCache(file);
    await fetchText('https://y/', { httpCache: cache });
    assert.equal(cache.entries.size, 0);
    await fs.writeFile(file, 'pas du gzip');
    assert.equal((await new HttpCache(file).load()).entries.size, 0);
    globalThis.fetch = async () => new Response(null, { status: 304 });
    await assert.rejects(fetchText('https://y/', { retries: 0 }), /HTTP 304/);
  } finally { globalThis.fetch = realFetch; }
});
