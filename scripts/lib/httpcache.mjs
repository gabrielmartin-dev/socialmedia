// Conditional requests: the feeds' last answers, kept between runs with their ETag /
// Last-Modified. A site whose feed has not changed answers « 304 » without sending it again:
// lighter for them, faster for us, and what makes a run every half hour reasonable.

import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { promisify } from 'node:util';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

/** Some sites answer 304 wrongly: the whole feed is asked again after this long. */
export const FULL_FETCH_MS = 12 * 3600e3;
const MAX_BODY = 2_000_000;

export class HttpCache {
  constructor(file, { now = Date.now } = {}) {
    this.file = file;
    this.now = now;
    this.entries = new Map(); // url -> { etag, modified, text, url, contentType, at }
    this.stats = { unchanged: 0, full: 0 };
  }

  /** A missing or corrupt file simply means that every feed is downloaded. */
  async load() {
    try {
      const raw = JSON.parse(await gunzip(await fs.readFile(this.file)));
      for (const [url, e] of Object.entries(raw)) if (typeof e?.text === 'string' && this.#fresh(e)) this.entries.set(url, e);
    } catch { /* first run, corrupt file */ }
    return this;
  }

  #fresh(e) { return this.now() - e.at < FULL_FETCH_MS; }

  /** Headers to ask for `url` only if it changed. */
  headers(url) {
    const e = this.entries.get(url);
    if (!e || !this.#fresh(e)) return {};
    return { ...(e.etag ? { 'If-None-Match': e.etag } : {}), ...(e.modified ? { 'If-Modified-Since': e.modified } : {}) };
  }

  /** The kept answer, after a 304. */
  unchanged(url) {
    const e = this.entries.get(url);
    if (!e) return null;
    this.stats.unchanged++;
    return { text: e.text, url: e.url, contentType: e.contentType };
  }

  store(url, res, answer) {
    this.stats.full++;
    const etag = res.headers.get('etag');
    const modified = res.headers.get('last-modified');
    if ((etag || modified) && answer.text.length <= MAX_BODY) this.entries.set(url, { etag, modified, ...answer, at: this.now() });
    else this.entries.delete(url);
  }

  async save() {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    await fs.writeFile(tmp, await gzip(JSON.stringify(Object.fromEntries([...this.entries].filter(([, e]) => this.#fresh(e))))));
    await fs.rename(tmp, this.file);
  }
}
