// « Affaires suivies » (⋯ menu → « Suivre cette affaire »): the page of a story, with its articles
// day by day, and the list of the stories at the top of the Signets page. See ../dossiers.js.

import {
  DOSSIERS_MAX, createDossier, updateDossiers, dossierOf, newCount, dayLabel,
} from '../dossiers.js';
import { $, h, svg, ICONS, toast, playEnter } from './dom.js';
import { state, isFeed, itemVisible, setDossiers } from './store.js';
import { renderEntry, stopAllInline } from './cards.js';
import { deactivateReel } from './reels.js';
import { claimPop } from './viewer.js';
import { returnTo } from './actions.js';

// One frame per opened page (dossier → profile → another dossier…), oldest first.
const frames = [];
const top = () => frames[frames.length - 1];
const byId = (id) => state.dossiers.find((d) => d.id === id);
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

/** Articles of the feeds, from the accounts followed. */
const loadedArticles = () => ['actus', 'tech']
  .flatMap((k) => state.data[k]?.entries || [])
  .flatMap((e) => (e.kind === 'group' ? e.items : [e]))
  .filter((i) => i.kind === 'article' && itemVisible(i));

function changed(list) {
  setDossiers(list);
  paintBadge();
  const slot = $('#dossier-list');
  if (slot) slot.replaceWith(dossierList());
}

/** The bookmark button of the top bar tells that a followed story has new articles. */
function paintBadge() {
  const n = state.dossiers.filter((d) => newCount(d)).length;
  $('#saved-btn').classList.toggle('has-new', n > 0);
  $('#saved-btn').setAttribute('aria-label', n ? `Signets, ${plural(n, 'affaire suivie a du nouveau', 'affaires suivies ont du nouveau')}` : 'Signets');
}

/** New data displayed: its articles join the stories they belong to. */
export function collectDossiers() {
  const next = state.dossiers.length ? updateDossiers(state.dossiers, loadedArticles()) : state.dossiers;
  if (next !== state.dossiers) changed(next); else paintBadge();
}

export const canFollowStory = (entry) => entry.kind === 'group' || entry.kind === 'article';
export const followedStory = (entry) => dossierOf(state.dossiers, entry);

function unfollow(dossier) {
  const before = state.dossiers;
  changed(before.filter((d) => d.id !== dossier.id));
  if (state.view === 'dossier' && top()?.id === dossier.id) history.back();
  toast('Affaire retirée', { action: { label: 'Annuler', run: () => { changed(before); toast('Annulé'); } } });
}

export function toggleStory(entry) {
  const followed = followedStory(entry);
  if (followed) { unfollow(followed); return; }
  if (state.dossiers.length >= DOSSIERS_MAX) { toast(`${DOSSIERS_MAX} affaires au maximum : retires-en une d’abord`); return; }
  const articles = loadedArticles();
  const dossier = createDossier(entry, articles.map((i) => i.title));
  // What the feeds already hold about it comes along, not counted as new.
  const [full] = updateDossiers([dossier], articles, dossier.createdAt);
  changed([full, ...state.dossiers]);
  toast(`Affaire suivie · ${plural(full.items.length, 'article', 'articles')}`, { action: { label: 'Voir', run: () => openDossier(full.id) } });
}

// ---------- List (Signets page) ----------

export function dossierList() {
  if (!state.dossiers.length) return h('div', { id: 'dossier-list' });
  return h('section', { id: 'dossier-list', class: 'set-section', 'aria-labelledby': 'dossier-list-title' },
    h('h2', { id: 'dossier-list-title', class: 'set-heading', text: 'Affaires suivies' }),
    h('div', { class: 'set-group' }, state.dossiers.map((d) => {
      const n = newCount(d);
      return h('button', { type: 'button', class: 'set-row', onclick: () => openDossier(d.id) },
        h('span', { class: 'set-label' },
          h('strong', { text: d.title }),
          h('small', { text: plural(d.items.length, 'article', 'articles') })),
        n ? h('span', { class: 'dossier-new', text: plural(n, 'nouveau', 'nouveaux') }) : null,
        h('span', { class: 'chevron', 'aria-hidden': 'true', text: '›' }));
    })));
}

// ---------- Page of a story ----------

function render(id) {
  const d = byId(id);
  const nodes = [h('div', { class: 'thread-bar' },
    h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => history.back() }, svg(ICONS.back, 22)),
    h('h1', { class: 'thread-title', text: 'Affaire suivie' }),
    d ? h('button', { class: 'follow-btn following dossier-stop', type: 'button', text: 'Ne plus suivre', onclick: () => unfollow(d) }) : null)];
  if (!d) nodes.push(h('div', { class: 'empty' }, h('strong', { text: 'Tu ne suis plus cette affaire' })));
  else {
    const since = top().since;
    nodes.push(h('div', { class: 'dossier-head' },
      h('h2', { text: d.title }),
      h('p', { text: `${plural(d.items.length, 'article', 'articles')} · mots suivis : ${d.terms.map((x) => x.w).join(', ')}` })));
    let day = null;
    for (const item of d.items) {
      const label = dayLabel(item.publishedAt);
      if (label !== day) { day = label; nodes.push(h('h3', { class: 'dossier-day', text: label })); }
      const card = renderEntry(item);
      if (item.addedAt > since) card.classList.add('dossier-fresh');
      nodes.push(card);
    }
  }
  $('#dossier-root').replaceChildren(...nodes);
}

function show() {
  deactivateReel();
  stopAllInline();
  state.view = 'dossier';
  document.body.classList.remove('videos-mode');
  document.body.classList.add('profile-mode'); // hides the top bar; the page has its own
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-dossier'));
  render(top().id);
}

export function openDossier(id) {
  const d = byId(id);
  if (!d || (state.view === 'dossier' && top()?.id === id)) return;
  if (isFeed(state.view)) state.feeds[state.view].scroll = window.scrollY;
  frames.push({ id, prev: state.view, scroll: window.scrollY, since: d.seenAt });
  $('#toast').classList.remove('show');
  history.pushState({ dossier: id }, '');
  show();
  changed(state.dossiers.map((x) => (x.id === id ? { ...x, seenAt: Date.now() } : x)));
  window.scrollTo({ top: 0 });
  playEnter($('#view-dossier'));
}

/** Back from a profile opened on the page. */
export function resumeDossier() {
  if (top()) show();
}

function close() {
  const frame = frames.pop();
  document.body.classList.remove('profile-mode');
  state.view = null;
  returnTo(frame.prev);
  window.scrollTo({ top: frame.scroll || 0 });
}

export function initDossiers() {
  window.addEventListener('popstate', (e) => {
    if (state.view === 'dossier' && claimPop(e)) close();
  });
  // Leaving through the tab bar abandons the opened pages.
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { frames.length = 0; }));
}
