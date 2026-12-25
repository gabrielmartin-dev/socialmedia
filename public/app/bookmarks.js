// Signets (bookmarks), like on X: a 🔖 button on every card and video, and a « Signets » page
// (🔖 of the top bar, or the side menu on a computer). Stored on the phone only (localStorage
// key `saved`, see ../saved.js): the whole post is kept, so it stays readable after it has left
// the collected feed. Nothing is sent anywhere, and a bookmark does not change the ranking.

import { leadItem } from '../saved.js';
import { $, h, svg, ICONS, toast, playEnter } from './dom.js';
import { state, isFeed, isSavedItem, setSaved } from './store.js';
import { renderEntry, stopAllInline } from './cards.js';
import { deactivateReel } from './reels.js';
import { switchView } from './tabs.js';
import { takeOff } from './remove.js';
import { claimPop } from './viewer.js';
import { dossierList } from './dossiers.js';
import { actions } from './actions.js';

const ICON = {
  off: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Zm1 2v12.3l5-2.86 5 2.86V5H7Z',
  on: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z',
};

const page = { open: false, prev: 'actus', scroll: 0 };

/** The id that a card's 🔖 stands for: a group bookmarks its lead article. */
const idOf = (entry) => leadItem(entry).id;

function setLook(btn, on) {
  btn.setAttribute('aria-pressed', String(on));
  btn.setAttribute('aria-label', on ? 'Retirer des signets' : 'Ajouter aux signets');
  btn.replaceChildren(svg(on ? ICON.on : ICON.off, btn._size));
}

/** Puts every 🔖 of `id` on screen (feed, Vidéos, profile, thread…) in step. */
export function paintBookmarks(id) {
  const sel = id ? `.bm[data-id="${CSS.escape(id)}"]` : '.bm';
  for (const btn of document.querySelectorAll(sel)) setLook(btn, isSavedItem(btn.dataset.id));
}

/**
 * Adds `entry` to the bookmarks, or takes it out. On the Signets page, taking it out also takes
 * the card off the page (« Annuler » puts it back).
 */
export function toggleBookmark(entry) {
  const item = leadItem(entry);
  const was = isSavedItem(item.id);
  if (!setSaved(item, !was)) { toast('Stockage du téléphone plein : impossible d’ajouter ce signet'); return; }
  const restore = was && state.view === 'bookmarks' ? takeOff([entry]) : null;
  paintBookmarks(item.id);
  afterChange();
  if (was) {
    toast('Retiré des signets', {
      action: { label: 'Annuler', run: () => { setSaved(item, true); undoRemove(restore); paintBookmarks(item.id); afterChange(); toast('Remis dans les signets'); } },
    });
  } else {
    toast('Ajouté aux signets', state.view === 'bookmarks' ? {} : { action: { label: 'Voir', run: openBookmarks } });
  }
}

/** Puts a card taken off the Signets page back (the page is redrawn when it showed the empty state meanwhile). */
function undoRemove(restore) {
  restore?.();
  if (state.view === 'bookmarks' && !document.querySelector('#bm-list .tweet:not(.removing)')) render();
}

/** The 🔖 button of a card (`reel`: the big round button of the Vidéos tab). */
export function bookmarkButton(entry, { reel = false } = {}) {
  const btn = h('button', {
    class: reel ? 'reel-btn bm' : 'bm', type: 'button', dataset: { id: idOf(entry) },
    onclick: (e) => { e.stopPropagation(); toggleBookmark(entry); },
  });
  btn._size = reel ? 24 : 18;
  setLook(btn, isSavedItem(btn.dataset.id));
  return btn;
}

// ---------- Signets page ----------

const countText = () => {
  const n = state.saved.length;
  return n ? `${n} signet${n > 1 ? 's' : ''}` : '';
};

function render() {
  const empty = h('div', { class: 'empty bm-empty' },
    h('strong', { text: 'Garde des posts pour plus tard' }),
    'Touche ', h('span', { class: 'bm-inline', 'aria-label': 'l’icône signet' }, svg(ICON.off, 18)),
    ' sous un post, un article ou une vidéo pour le retrouver ici, même quand il a disparu du fil. Tes signets restent sur ce téléphone, personne d’autre ne les voit.');
  $('#bookmarks-root').replaceChildren(
    h('div', { class: 'thread-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: () => history.back() }, svg(ICONS.back, 22)),
      h('div', { class: 'bm-heading' },
        h('h1', { class: 'thread-title', text: 'Signets' }),
        h('div', { class: 'bm-count', id: 'bm-count', text: countText() }))),
    dossierList(),
    h('div', { class: 'bm-list', id: 'bm-list' }, state.saved.length ? state.saved.map((item) => renderEntry(item)) : empty),
  );
}

function show() {
  deactivateReel();
  stopAllInline();
  state.view = 'bookmarks';
  document.body.classList.remove('videos-mode');
  document.body.classList.add('profile-mode'); // hides the top bar; the page has its own
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-bookmarks'));
}

export function openBookmarks() {
  if (state.view === 'bookmarks') { window.scrollTo({ top: 0 }); return; }
  page.prev = state.view;
  page.scroll = window.scrollY;
  if (isFeed(state.view)) state.feeds[state.view].scroll = window.scrollY;
  page.open = true;
  $('#toast').classList.remove('show'); // « Ajouté aux signets · Voir » has done its job
  history.pushState({ bookmarks: true }, '');
  show();
  render();
  window.scrollTo({ top: 0 });
  playEnter($('#view-bookmarks'));
}

/** Back from a thread / profile opened from the Signets page: show it again, as it was. */
export function resumeBookmarks() {
  show();
  $('#bm-count').textContent = countText();
}

function close() {
  page.open = false;
  document.body.classList.remove('profile-mode');
  state.view = null;
  // A profile, a thread or the settings below are left behind (as the settings page does).
  switchView(['profile', 'thread', 'settings', 'bookmarks', 'dossier'].includes(page.prev) || !page.prev ? 'actus' : page.prev);
  window.scrollTo({ top: page.scroll || 0 });
}

/** The count on the Signets page, and the Discover search, follow a bookmark added / removed. */
function afterChange() {
  const count = document.getElementById('bm-count');
  if (count) count.textContent = countText();
  // The last bookmark removed on the page: show the empty state.
  if (state.view === 'bookmarks' && !state.saved.length) setTimeout(() => { if (state.view === 'bookmarks' && !state.saved.length) render(); }, 260);
  actions.afterSavedChange();
}
export { afterChange as afterBookmarkChange };

export function initBookmarks() {
  $('#saved-btn').addEventListener('click', openBookmarks);
  window.addEventListener('popstate', (e) => {
    if (state.view === 'bookmarks' && claimPop(e)) close();
  });
  // Leaving through the tab bar abandons the page.
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => { page.open = false; }));
}
