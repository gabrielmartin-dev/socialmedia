// « Affaires suivies »: which articles join a story, what is kept, and the pages.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDossier, matches, updateDossiers, newCount, dossierOf, sanitizeDossiers, dayLabel, DOSSIER_ITEMS_MAX } from '../public/dossiers.js';
import { withApp, skip, PHONE, toTop } from './helpers/browser.mjs';

const NOW = Date.parse('2026-12-25T12:00:00Z');
let n = 0;
const art = (title, extra = {}) => ({ id: `a${++n}`, kind: 'article', platform: 'rss', title, url: `https://ex.org/${n}`, source: { id: `s${n}`, name: 'M' }, publishedAt: new Date(NOW - n * 60e3).toISOString(), ...extra });

// Real titles of 2026-12-25.
const LISIEUX = [
  'Lisieux (Calvados) : attaque raciste contre trois enfants',
  'À Lisieux, trois enfants visés par une attaque raciste dans l’indifférence quasi générale',
  'Présidentielle 2027 : après l’attaque raciste de Lisieux, la gauche pointe les dangers de l’extrême droite',
  'Lisieux : une manifestation contre le racisme organisée le 7 janvier après la plainte d’une famille',
];
const OTHERS = [
  'En Guadeloupe, un homme de 29 ans tué par des gendarmes lors d’une tentative de braquage',
  'Dans les data centers d’OVHcloud, la grève pour les salaires et de meilleures conditions de travail',
  'Présidentielle 2027 : l’élection finalement avancée d’une semaine',
  'Gadi Eisenkot, le premier ministre israélien, va rencontrer Donald Trump aux Etats-Unis',
  'Un homme jugé pour l’incendie d’une école, trois enfants blessés',
];
const seed = art('A Lisieux, un homme placé en détention provisoire après une agression raciste d’enfants');

test('a story picks up its next articles, whatever their wording, and nothing else', () => {
  const d = createDossier(seed, [seed.title, ...LISIEUX, ...OTHERS], NOW);
  assert.equal(d.terms[0].w, 'Lisieux', 'the name comes first, as written');
  for (const t of LISIEUX.slice(0, 3)) assert.ok(matches(d, art(t)), t);
  assert.ok(matches(d, art('Lisieux : la marche blanche', { text: 'Après l’agression raciste, la ville se rassemble.' })), 'the summary counts');
  for (const t of OTHERS) assert.ok(!matches(d, art(t)), t);
});

test('update: new articles once, newest first, counted as new until the page is opened', () => {
  const titles = [seed.title, ...LISIEUX, ...OTHERS];
  const list = [createDossier(seed, titles, NOW)];
  const articles = [seed, ...LISIEUX.slice(0, 2).map((t) => art(t)), ...OTHERS.map((t) => art(t))];
  const next = updateDossiers(list, articles, NOW + 1000);
  assert.equal(next[0].items.length, 3);
  assert.equal(newCount(next[0]), 2);
  assert.equal(updateDossiers(next, articles, NOW + 2000), next, 'same array when nothing is new');
  assert.equal(dossierOf(next, articles[1]), next[0]);
  assert.equal(dossierOf(next, articles[4]), null);
  const many = updateDossiers(next, Array.from({ length: 90 }, () => art(LISIEUX[0])), NOW);
  assert.equal(many[0].items.length, DOSSIER_ITEMS_MAX);
});

test('stored stories are checked, days are named', () => {
  const ok = createDossier(seed, [seed.title], NOW);
  assert.deepEqual(sanitizeDossiers([ok, null, { id: 'x' }, { ...ok, items: [{ id: 3 }] }]).map((d) => d.id), [ok.id]);
  assert.deepEqual(sanitizeDossiers('x'), []);
  const now = new Date(2026, 11, 25, 9);
  assert.equal(dayLabel(new Date(2026, 11, 25, 1).toISOString(), now), 'Aujourd’hui');
  assert.equal(dayLabel(new Date(2026, 11, 24, 23).toISOString(), now), 'Hier');
  assert.equal(dayLabel(new Date(2026, 11, 22, 9).toISOString(), now), 'Mardi 22 décembre');
});

test('browser: follow a story, find it in Signets with its new article, then stop following it', { skip, timeout: 90_000 }, async () => {
  await withApp(PHONE, async (page, { net }) => {
    await page.locator('#actus-list .tweet.group', { hasText: 'intersyndicale' }).locator('.more').click();
    await page.click('#sheet-dossier');
    await page.waitForSelector('#toast.show:has-text("Affaire suivie")');
    // The next collection brings one more article about it.
    net.data.actus = (doc) => {
      const one = doc.entries.find((e) => e.kind === 'article');
      return { ...doc, entries: [{ ...one, id: 'suite', url: 'https://example.org/suite', title: 'Grève de jeudi : l’intersyndicale annonce une nouvelle journée sur les retraites', publishedAt: new Date().toISOString() }, ...doc.entries] };
    };
    await page.reload();
    await page.waitForSelector('#saved-btn.has-new');
    await toTop(page);
    await page.click('#saved-btn');
    await page.waitForSelector('#dossier-list .dossier-new:has-text("1 nouveau")');
    await page.click('#dossier-list .set-row');
    await page.waitForSelector('#view-dossier.active .dossier-fresh[data-id="suite"]');
    assert.equal(await page.locator('#dossier-root .dossier-day').first().textContent(), 'Aujourd’hui');
    // A profile opened from the page comes back to it.
    await page.locator('#dossier-root .tweet-avatar').first().click();
    await page.waitForSelector('#view-profile.active');
    await page.goBack();
    await page.waitForSelector('#view-dossier.active .tweet');
    await page.goBack();
    await page.waitForSelector('#view-bookmarks.active');
    assert.equal(await page.locator('.dossier-new').count(), 0, 'seen');
    await page.click('#dossier-list .set-row');
    await page.click('.dossier-stop');
    await page.waitForSelector('#view-bookmarks.active');
    assert.equal(await page.locator('#dossier-list .set-row').count(), 0);
    await page.click('#toast .toast-action');
    await page.waitForSelector('#dossier-list .set-row');
  });
});
