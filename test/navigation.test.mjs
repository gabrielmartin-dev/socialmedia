// Back, resets and search, in the real app (see helpers/browser.mjs).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withApp, skip, PHONE, toTop } from './helpers/browser.mjs';

const opts = { skip, timeout: 90_000 };
const stored = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const onView = (page, name) => page.waitForSelector(`#view-${name}.active`);

test('browser: back closes one page at a time, thread → profile → thread → feed', opts, async () => {
  await withApp(PHONE, async (page) => {
    await page.locator('#actus-list .thread-btn').first().click();
    await page.locator('#view-thread .thread-reply .tweet-avatar').first().click();
    await onView(page, 'profile');
    await page.goBack();
    await onView(page, 'thread');
    await page.waitForTimeout(200); // a second handler would have closed it too
    await onView(page, 'thread');
    await page.goBack();
    await onView(page, 'actus');
  });
});

test('browser: a profile opened from a thread opened from a profile comes back to the first one', opts, async () => {
  await withApp(PHONE, async (page) => {
    const name = () => page.textContent('.profile-name');
    await page.locator('#actus-list .tweet', { has: page.locator('.thread-btn') }).first().locator('.tweet-avatar').click();
    await onView(page, 'profile');
    const first = await name();
    await page.locator('#view-profile .thread-btn').first().click();
    await page.locator('#view-thread .thread-reply .tweet-avatar').first().click();
    await onView(page, 'profile');
    assert.notEqual(await name(), first);
    await page.goBack();
    await onView(page, 'thread');
    await page.goBack();
    await onView(page, 'profile');
    assert.equal(await name(), first);
    assert.ok(await page.locator('#view-profile .tweet').count(), 'with its posts');
    await page.goBack();
    await onView(page, 'actus');
  });
});

test('browser: « Remettre le tri à zéro » clears the votes too, « Annuler » gives them back', opts, async () => {
  await withApp(PHONE, async (page) => {
    await page.locator('#actus-list .votes button').first().click();
    const votes = await stored(page, 'votes');
    assert.equal(Object.keys(votes).length, 1);
    await toTop(page);
    await page.click('#settings-btn');
    await page.click('text=Remettre le tri à zéro');
    assert.deepEqual(await stored(page, 'votes'), {});
    await page.click('#toast .toast-action');
    assert.deepEqual(await stored(page, 'votes'), votes);
    await page.click('text=Remettre le tri à zéro');
    await page.goBack();
    await onView(page, 'actus');
    assert.equal(await page.locator('#actus-list .votes button[aria-pressed=true]').count(), 0, 'no thumb left on');
  });
});

test('browser: « Tout effacer » leaves nothing of the previous use', opts, async () => {
  await withApp(PHONE, async (page) => {
    await page.locator('#actus-list .votes button').first().click();
    await page.locator('#actus-list .bm').first().click();
    await page.evaluate(() => { localStorage.setItem('videoPos', '{"x":{"t":12}}'); window.scrollTo(0, 1500); });
    await toTop(page);
    await toTop(page);
   await page.click('#settings-btn');
    await page.click('.set-row.danger');
    // What the page saves when it is left (visit, screen, position…) must not come back.
    const url = page.url();
    await page.route(url, (r) => r.fulfill({ contentType: 'text/html', body: '<p id="blank">blank</p>' }));
    await page.click('.info-action.danger');
    await page.waitForSelector('#blank');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['installGuide']);
  });
});

test('browser: a search answer that comes after the field was cleared is dropped', opts, async () => {
  await withApp(PHONE, async (page) => {
    await page.click('.tab[data-view=discover]');
    const asked = page.waitForRequest(/searchActors/);
    await page.fill('#discover-search', 'greve');
    await asked;
    await page.fill('#discover-search', '');
    await page.waitForTimeout(1200);
    assert.doesNotMatch(await page.textContent('#discover-results'), /Compte trouvé/);
  }, { searchDelay: 700 });
});
