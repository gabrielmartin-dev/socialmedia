// Mots masqués, L'essentiel du jour, Partager.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMuted, removeMuted, sanitizeMuted, mutedTest, mutedNote } from '../public/muted.js';
import { pickEssentiel, dayKey } from '../public/essentiel.js';
import { withApp, skip, PHONE, toTop } from './helpers/browser.mjs';

const NOW = Date.parse('2026-12-25T12:00:00Z');
const H = 3600e3;

test('muted words: whole words, accents, case and plural ignored, every text of the item read', () => {
  const list = addMuted(addMuted([], 'Harry Potter', 'always', NOW), 'grève', 'day', NOW);
  const muted = mutedTest(list);
  assert.ok(muted({ title: 'Le retour de HARRY POTTER' }, NOW));
  assert.ok(muted({ text: 'Les greves continuent' }, NOW));
  assert.ok(muted({ text: 'x', external: { title: 'Harry-Potter en série' } }, NOW));
  assert.ok(!muted({ title: 'Potter et compagnie' }, NOW));
  assert.ok(!muted({ title: 'Les grévistes' }, NOW), 'another word');
  assert.ok(!muted({ title: 'Grève' }, NOW + 25 * H), 'expired after a day');
  assert.ok(!mutedTest([])({ title: 'Grève' }));
  assert.doesNotThrow(() => mutedTest(addMuted([], 'c++ (test'))({ title: 'x' }));
});

test('muted words: list handling', () => {
  assert.equal(addMuted([], ' a '), null);
  assert.equal(addMuted([], '--'), null);
  let list = addMuted([], 'Musk', 'always', NOW);
  list = addMuted(list, 'musk', 'week', NOW);
  assert.equal(list.length, 1, 'same word: its duration changes');
  assert.equal(mutedNote(list[0], NOW), 'Encore 7 jours');
  assert.equal(mutedNote({ w: 'x', until: null }), 'Toujours');
  assert.deepEqual(removeMuted(list, 'MUSK'), []);
  assert.deepEqual(sanitizeMuted([{ w: 'ok', until: null }, { w: 'vieux', until: NOW - 1 }, { w: 3 }, null, { w: 'x' }], NOW), [{ w: 'ok', until: null }]);
  assert.deepEqual(sanitizeMuted('x'), []);
});

test('essentiel: the most covered stories of the last 24 h, nothing on a slow day', () => {
  const group = (id, n, h) => ({ kind: 'group', id, items: Array.from({ length: n }, (_, i) => ({ source: { id: `s${i}` }, publishedAt: new Date(NOW - (h + i) * H).toISOString() })) });
  const entries = [group('a', 2, 1), group('b', 5, 3), group('old', 7, 30), { kind: 'article', id: 'x' }, group('c', 2, 0), group('d', 3, 2)];
  assert.deepEqual(pickEssentiel(entries, { now: NOW }).map((e) => e.id), ['b', 'd', 'c', 'a']);
  assert.deepEqual(pickEssentiel(entries, { now: NOW, max: 2, min: 1 }).map((e) => e.id), ['b', 'd']);
  assert.deepEqual(pickEssentiel(entries.slice(0, 2), { now: NOW }), []);
  assert.equal(dayKey(new Date(2026, 0, 5)), '2026-01-05');
});

const opts = { skip, timeout: 90_000 };

test('browser: L’essentiel opens a story, « C’est lu » puts it away until tomorrow', opts, async () => {
  await withApp(PHONE, async (page) => {
    await page.waitForSelector('#essentiel:not([hidden])');
    assert.equal(await page.locator('#essentiel .ess-story').count(), 3);
    await page.locator('#essentiel summary').first().click();
    assert.ok(await page.locator('#essentiel details[open] .group-item').count() >= 2);
    await page.click('#essentiel .ess-foot button');
    assert.ok(await page.locator('#essentiel').isHidden());
    await page.reload();
    await page.waitForSelector('#actus-list .tweet');
    assert.ok(await page.locator('#essentiel').isHidden());
  });
});

test('browser: a muted word leaves the feed, and comes back when taken off', opts, async () => {
  await withApp(PHONE, async (page) => {
    const count = () => page.locator('#actus-list .tweet', { hasText: 'motion de censure' }).count();
    assert.ok(await count());
    const back = async () => { await page.goBack(); await page.goBack(); await page.waitForSelector('#view-actus.active'); };
    await toTop(page);
    await page.click('#settings-btn');
    await page.click('text=Mots masqués');
    await page.fill('#mute-word', 'Motion de censure');
    await page.click('text=1 semaine');
    await page.click('text=Masquer ce mot');
    await page.waitForSelector('text=Encore 7 jours');
    await back();
    assert.equal(await count(), 0);
    await toTop(page);
    await page.click('#settings-btn');
    await page.click('text=Mots masqués');
    await page.click('[aria-label="Retirer Motion de censure"]');
    await back();
    assert.ok(await count());
  });
});

test('browser: Partager hands the original link to the phone, or copies it', opts, async () => {
  await withApp(PHONE, async (page) => {
    const open = async () => { await page.locator('#actus-list .tweet:not(.group) .more').first().click(); await page.click('#sheet-share'); };
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.shared = d; } });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { window.copied = t; } } });
    });
    await open();
    const shared = await page.evaluate(() => window.shared);
    assert.match(shared.url, /^https:\/\//);
    assert.ok(shared.title);
    await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }));
    await open();
    await page.waitForSelector('#toast.show:has-text("Lien copié")');
    assert.equal(await page.evaluate(() => window.copied), shared.url);
  });
});
