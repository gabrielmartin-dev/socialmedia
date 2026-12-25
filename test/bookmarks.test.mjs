// Signets (bookmarks), like on X: 🔖 on every card and video, a « Signets » page, the whole post
// kept on the phone (it stays there after it has left the collected feed).
//
// 1. Static checks, always run (CI included).
// 2. A browser run (Playwright) when Playwright and the demo data (`npm run sample`) are
//    available — skipped otherwise.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { withApp, skip, PUBLIC, toTop } from './helpers/browser.mjs';

const read = (f) => fs.readFile(path.join(PUBLIC, f), 'utf8');

test('the Signets module is in the offline shell', async () => {
  assert.match(await read('sw.js'), /'app\/bookmarks\.js'/);
});

test('nothing visible still says « Enregistrés »', async () => {
  for (const f of ['index.html', 'app/sheet.js', 'app/discover.js', 'app/settings.js', 'app/bookmarks.js']) {
    assert.doesNotMatch(await read(f), /Enregistrés|Enregistrer</, f);
  }
});

// ---------- Browser run ----------

const savedIds = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('saved') || '[]').map((i) => i.id));

test('browser: 🔖 adds a post to the Signets page, which keeps it and takes it out again', { skip, timeout: 90_000 }, async () => {
  await withApp({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
    const btn = page.locator('#actus-list .tweet .bm').first();
    const id = await btn.getAttribute('data-id');
    await btn.click();
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await savedIds(page), [id]);
    // The ranking is not touched: no vote, no preference change.
    assert.equal(await page.evaluate(() => localStorage.getItem('votes')), null);

    await toTop(page); // the bars slide away when the page scrolls down
    await toTop(page);
   await page.click('#saved-btn');
    await page.waitForSelector('#view-bookmarks.active');
    assert.equal(await page.textContent('#bm-count'), '1 signet');
    assert.equal(await page.locator('#bm-list .tweet').count(), 1);
    assert.equal(await page.locator('#bm-list .bm').first().getAttribute('aria-pressed'), 'true');

    // Still there after a reload, even if the post is gone from the collected data.
    await page.goBack();
    await page.waitForSelector('#view-actus.active');
    await page.route('**/data/*.json', (r) => r.fulfill({ status: 404 }));
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#actus-list .empty')); // app booted (empty state)
    await toTop(page);
    await page.click('#saved-btn');
    await page.waitForSelector('#bm-list .tweet');

    // Taking it out on the page removes the card, « Annuler » puts it back.
    await page.locator('#bm-list .bm').first().click();
    assert.deepEqual(await savedIds(page), []);
    await page.waitForFunction(() => !document.querySelector('#bm-list .tweet:not(.removing)'));
    await page.click('#toast .toast-action');
    await page.waitForSelector('#bm-list .tweet');
    assert.deepEqual(await savedIds(page), [id]);
  });
});

test('browser: 🔖 in Vidéos, and back from a profile opened on the Signets page', { skip, timeout: 90_000 }, async () => {
  await withApp({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page) => {
    await page.click('.tab[data-view=videos]');
    const btn = page.locator('#videos-list .reel .reel-btn.bm').first();
    await btn.click();
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    // The side buttons stay above the tab bar.
    const [side, bar] = await page.evaluate(() => [document.querySelector('.reel .reel-side').getBoundingClientRect().top, innerHeight]);
    assert.ok(side > 0 && side < bar, 'the side column fits on screen');

    await page.click('.tab[data-view=actus]');
    await toTop(page);
    await page.click('#saved-btn');
    await page.waitForSelector('#bm-list .tweet');
    await page.locator('#bm-list .tweet .name.clickable').first().click();
    await page.waitForSelector('#view-profile.active');
    await page.goBack();
    await page.waitForSelector('#view-bookmarks.active');
    await page.goBack();
    await page.waitForSelector('#view-actus.active');
  });
});
