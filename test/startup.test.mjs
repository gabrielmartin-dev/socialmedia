// Launch from the data of the previous visit, and posts of the suggested accounts apart.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitDocs, splitSuggested } from '../scripts/lib/suggested.mjs';
import { packFeed, unpackFeed, withSuggested } from '../public/pack.js';
import { withApp, skip, PHONE } from './helpers/browser.mjs';

const item = (id, suggested, extra = {}) => ({ id, kind: 'article', source: { id: `s-${id}`, name: id, ...(suggested ? { suggested: true } : {}) }, title: id, ...extra });

test('suggested entries: apart, except hashtag videos and groups with a followed source', () => {
  const mixed = { id: 'g1', kind: 'group', items: [item('a'), item('b', true)] };
  const all = { id: 'g2', kind: 'group', items: [item('c', true), item('d', true)] };
  const tagged = item('v', true, { tag: 'greve' });
  const { main, suggested } = splitSuggested([item('x'), item('y', true), mixed, all, tagged]);
  assert.deepEqual(main.map((e) => e.id), ['x', 'g1', 'v']);
  assert.deepEqual(suggested.map((e) => e.id), ['y', 'g2']);
});

test('withSuggested gives back every entry, once, through the packed format', () => {
  const entries = [item('x'), item('y', true), { id: 'g', kind: 'group', items: [item('a'), item('b', true)] }];
  const { main, suggested } = splitDocs({ actus: { generatedAt: 'now', entries } });
  assert.equal(main.actus.generatedAt, 'now');
  const doc = unpackFeed(packFeed(main.actus));
  const extra = unpackFeed(packFeed(suggested.actus));
  const both = withSuggested(doc, extra);
  assert.deepEqual(both.entries.map((e) => e.id).sort(), ['g', 'x', 'y']);
  assert.equal(withSuggested(both, extra).entries.length, 3, 'never twice');
  // Another collection grouped `b` alone in the suggestions: already in the group, left out.
  assert.equal(withSuggested(doc, { entries: [item('b', true)] }).entries.length, 2);
  assert.equal(withSuggested(doc, null), doc);
});

const opts = { skip, timeout: 90_000 };

test('browser: on a slow network the previous data is shown at once, the new one waits behind the pill', opts, async () => {
  await withApp(PHONE, async (page, { net }) => {
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.reload(); // this time the service worker keeps the data
    await page.waitForSelector('#actus-list .tweet');
    await page.waitForFunction(async () => (await (await caches.open('data')).keys()).length >= 6);
    net.dataDelay = 5000;
    net.data.actus = (doc) => ({ ...doc, generatedAt: new Date().toISOString(), entries: [{ ...doc.entries.find((e) => e.kind !== 'group'), id: 'tout-neuf', title: 'Tout neuf' }, ...doc.entries] });
    const start = Date.now();
    await page.reload({ waitUntil: 'commit' });
    await page.waitForSelector('#actus-list .tweet');
    assert.ok(Date.now() - start < 4000, `shown after ${Date.now() - start} ms`);
    assert.equal(await page.locator('#new-pill').isVisible(), false);
    const order = () => page.$$eval('#actus-list .tweet', (els) => els.map((e) => e.dataset.id));
    const before = await order();
    await page.waitForSelector('#new-pill:not([hidden])');
    assert.deepEqual(await order(), before, 'nothing moved');
    await page.click('#new-pill');
    await page.waitForSelector('#actus-list .tweet[data-id="tout-neuf"]');
  }, { serviceWorker: true });
});

test('browser: suggested.json is only downloaded for Découvrir or a followed suggestion', opts, async () => {
  await withApp(PHONE, async (page, { net }) => {
    assert.ok(!net.asked.includes('suggested'));
    await page.click('.tab[data-view=discover]');
    assert.ok(!net.asked.includes('suggested'));
    await page.click('#dtab-suggestions');
    const row = page.locator('#discover-results .account', { hasText: 'Média suggéré E' });
    await row.waitFor();
    await page.waitForFunction(() => /1 /.test(document.querySelector('#discover-results')?.textContent));
    assert.equal(net.asked.filter((n) => n === 'suggested').length, 1);
    await row.locator('.follow-btn').click();
    await page.click('.tab[data-view=actus]');
    await page.waitForSelector('#actus-list .tweet:has-text("cheminots")');
    // Next launch: asked with the rest, the followed account is in the feed from the start.
    await page.reload();
    await page.waitForSelector('#actus-list .tweet');
    assert.equal(net.asked.filter((n) => n === 'suggested').length, 2);
    await page.waitForSelector('#actus-list .tweet:has-text("cheminots")');
  });
});
