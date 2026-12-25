// Runs the real app in Chromium for the tests, on the demo data (`npm run sample`), with every
// other site unreachable except a small fake of the Bluesky API.
// `skip` says why the browser tests can't run here (they always do on a pull request).

import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

export const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url));

let playwright = null;
try { playwright = createRequire(import.meta.url)('playwright'); } catch { /* not installed */ }
const hasData = await fs.access(path.join(PUBLIC, 'data', 'videos.json')).then(() => true, () => false);
export const skip = !playwright ? 'Playwright not installed' : !hasData ? 'no data (npm run sample)' : false;

export const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

const post = (handle, rkey, text) => ({
  uri: `at://did:plc:${handle}/app.bsky.feed.post/${rkey}`,
  author: { did: `did:plc:${handle}`, handle, displayName: handle },
  record: { text, createdAt: new Date(Date.now() - 36e5).toISOString() },
  replyCount: 1, likeCount: 2, repostCount: 0,
});

/** Fake Bluesky API: every account has one post, every post one answer from bob.example. */
async function bluesky(route, { searchDelay = 0 } = {}) {
  const url = new URL(route.request().url());
  const json = (o) => route.fulfill({ json: o, headers: { 'access-control-allow-origin': '*' } });
  const method = url.pathname.split('.').pop();
  const actor = url.searchParams.get('actor');
  if (method === 'getAuthorFeed') return json({ feed: [{ post: post(actor, 'p1', `Un post de ${actor}`) }] });
  if (method === 'getProfile') return json({ handle: actor, displayName: actor });
  if (method === 'searchActors') {
    await new Promise((r) => setTimeout(r, searchDelay));
    return json({ actors: [{ handle: 'trouve.example', displayName: 'Compte trouvé' }] });
  }
  if (method === 'getPostThread') {
    const [, handle, rkey] = /at:\/\/(?:did:plc:)?([^/]+)\/.*\/(.+)$/.exec(url.searchParams.get('uri'));
    return json({ thread: {
      $type: 'app.bsky.feed.defs#threadViewPost', post: post(handle, rkey, 'Le post ouvert'),
      replies: [{ $type: 'app.bsky.feed.defs#threadViewPost', post: post('bob.example', 'r1', 'Une réponse de Bob'), replies: [] }],
    } });
  }
  return route.abort();
}

/**
 * Opens the app and calls `run(page, { base, ctx, net })`. `contextOptions` are Playwright's; `net`
 * changes what the server answers; `searchDelay`
 * slows the account search; `beforeOpen(context)` runs before the first page load.
 */
export async function withApp(contextOptions, run, { searchDelay, beforeOpen, serviceWorker = false } = {}) {
  const net = { dataDelay: 0, data: {}, asked: [] }; // `data`: file name → function changing its JSON
  const server = http.createServer(async (req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(PUBLIC, path.normalize(p));
    if ((p === '/sw.js' && !serviceWorker) || !file.startsWith(PUBLIC)) { res.writeHead(404).end(); return; }
    const name = /^\/data\/(\w+)\.json$/.exec(p)?.[1];
    if (name) { net.asked.push(name); await new Promise((r) => setTimeout(r, net.dataDelay)); }
    try {
      let body = await fs.readFile(file);
      if (net.data[name]) body = JSON.stringify(net.data[name](JSON.parse(body)));
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, r));
  const browser = await playwright.chromium.launch();
  try {
    const ctx = await browser.newContext(contextOptions);
    ctx.setDefaultTimeout(15_000);
    await ctx.addInitScript(() => { try { localStorage.setItem('installGuide', '1'); } catch { /* */ } });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => (r.request().url().includes('/xrpc/') ? bluesky(r, { searchDelay }) : r.abort()));
    const base = `http://127.0.0.1:${server.address().port}/`;
    await beforeOpen?.(ctx);
    const page = await ctx.newPage();
    await page.goto(base);
    await page.waitForSelector('#actus-list .tweet');
    await run(page, { base, ctx, net });
  } finally {
    await browser.close();
    server.close();
  }
}

/** Back to the top of the page, with the top bar shown. */
export async function toTop(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('.topbar').getBoundingClientRect().top >= 0);
}
