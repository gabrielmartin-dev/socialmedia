// Bottom sheet of a card (⋯): save, more / less of this, hide, follow, open the original.
// Every action that changes something offers « Annuler » in the toast.

import { lessSource, lessKeywords, applyMore, topicsOf, keywordsOf } from '../rank.js';
import { leadItem } from '../saved.js';
import { toggleBookmark } from './bookmarks.js';
import { canFollowStory, followedStory, toggleStory } from './dossiers.js';
import { hasPaid, isPaid } from '../paywall.js';
import { exactTime } from '../freshness.js';
import { safeUrl } from '../url.js';
import { truncate } from '../norm.js';
import { $, toast } from './dom.js';
import { state, isFollowed, isFeed, savePrefs, accountFromSource, isSavedItem, markOpened, setHidePaid } from './store.js';
import { trapFocus } from './focus.js';
import { setFollow } from './follow.js';
import { takeOff, entriesOfSource, itemsMatching } from './remove.js';
import { prefsChanged } from './retune.js';

let sheetEntry = null;
let releaseFocus = null;

const topicLabel = (id) => state.data.topics?.topics?.[id]?.label || id;

/** Applies a preference change and offers to revert it. `change()` returns the undo function. */
function withUndo(message, change, opts) {
  const undo = change();
  prefsChanged(opts);
  toast(message, { action: { label: 'Annuler', run: () => { undo(); prefsChanged(); toast('Annulé'); } } });
}

export function openSheet(entry) {
  sheetEntry = entry;
  const isGroup = entry.kind === 'group';
  const name = isGroup ? '' : entry.source.name;
  const topics = topicsOf(entry, state.data.topics?.topicMinScore ?? 1).map(topicLabel);
  const kws = keywordsOf(entry);

  const saved = isSavedItem(leadItem(entry).id);
  $('#sheet-save').querySelector('strong').textContent = saved ? 'Retirer des signets' : 'Ajouter aux signets';
  $('#sheet-save-sub').textContent = saved ? '' : isGroup ? 'L’article principal, pour le retrouver plus tard' : 'Pour le retrouver plus tard';

  $('#sheet-share').hidden = !shareData(entry);
  $('#sheet-share-sub').textContent = navigator.share ? (isGroup ? 'L’article principal' : '') : 'Copier le lien';

  $('#sheet-dossier').hidden = !canFollowStory(entry);
  const story = canFollowStory(entry) && followedStory(entry);
  $('#sheet-dossier').querySelector('strong').textContent = story ? 'Ne plus suivre cette affaire' : 'Suivre cette affaire';
  $('#sheet-dossier-sub').textContent = story ? '' : 'Ses prochains articles seront réunis dans tes signets';

  $('#sheet-more-sub').textContent = [isGroup ? null : name, ...topics].filter(Boolean).join(' · ') || 'Ce type de contenu';

  const lessSrc = $('#sheet-less-source');
  lessSrc.hidden = isGroup; // a group has no single source
  $('#sheet-less-source-title').textContent = `Moins de ${name}`;
  const lessTopic = $('#sheet-less-topic');
  lessTopic.hidden = !kws.length;
  $('#sheet-less-topic-title').textContent = `Moins de ${topics.length ? topics.join(' et ') : 'ce sujet'}`;
  $('#sheet-less-topic-sub').textContent = kws.length ? `Mots-clés : ${kws.slice(0, 5).map((k) => k.k).join(', ')}` : '';

  // On a paid article (Actus, Tech): set every paid article aside in one go.
  $('#sheet-hide-paid').hidden = !(hasPaid(entry) && isFeed(state.view) && !state.hidePaid);

  const followBtn = $('#sheet-follow');
  followBtn.hidden = isGroup;
  if (!isGroup) {
    const following = isFollowed(entry.source, { strict: true });
    followBtn.querySelector('strong').textContent = following ? `Ne plus suivre ${name}` : `Suivre ${name}`;
  }
  const link = $('#sheet-open');
  const openHref = isGroup ? null : safeUrl(entry.url, location.href);
  link.hidden = !openHref;
  if (openHref) link.href = openHref; else link.removeAttribute('href');

  // Exact date and time (the cards only show a relative time).
  const date = isGroup ? entry.items.map((i) => i.publishedAt).sort().pop() : entry.publishedAt;
  $('#sheet-time').textContent = date ? `${isGroup ? 'Dernier article' : 'Publié'} le ${exactTime(date)}` : '';

  $('#sheet').hidden = false;
  $('#sheet-backdrop').hidden = false;
  releaseFocus?.();
  // Focus goes into the sheet, Tab stays inside, Escape closes, focus returns to the ⋯ button.
  releaseFocus = trapFocus($('#sheet'), { onClose: closeSheet, keep: [$('#sheet-backdrop'), $('#toast')] });
}

export function closeSheet() {
  const release = releaseFocus;
  releaseFocus = null;
  $('#sheet').hidden = true;
  $('#sheet-backdrop').hidden = true;
  sheetEntry = null;
  release?.(); // after hiding: restoring focus on the opener must not be blocked by inert
}

/** What « Partager » sends: the original page (a group: its lead article). null without a link. */
function shareData(entry) {
  const item = leadItem(entry);
  const url = safeUrl(item.url, location.href);
  if (!url) return null;
  const title = item.title || `${item.source?.name || ''} : ${truncate(String(item.text || '').replace(/\s+/g, ' '), 100)}`;
  return { title, url };
}

/** Runs `fn(entry)` after closing the sheet. */
const onEntry = (fn) => () => {
  const entry = sheetEntry;
  closeSheet();
  if (entry) fn(entry);
};

export function initSheet() {
  $('#sheet-backdrop').addEventListener('click', closeSheet);
  $('#sheet-cancel').addEventListener('click', closeSheet);
  $('#sheet-open').addEventListener('click', () => {
    if (sheetEntry?.kind === 'article') markOpened(sheetEntry.id);
    closeSheet();
  });

  $('#sheet-save').addEventListener('click', onEntry(toggleBookmark));

  $('#sheet-share').addEventListener('click', onEntry(async (entry) => {
    const data = shareData(entry);
    if (navigator.share) {
      try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; /* refused: copy instead */ }
    }
    try { await navigator.clipboard.writeText(data.url); toast('Lien copié'); } catch { toast('Impossible de copier le lien'); }
  }));

  $('#sheet-dossier').addEventListener('click', onEntry(toggleStory));

  $('#sheet-more').addEventListener('click', onEntry((entry) => {
    withUndo('C’est noté : plus de ça dans la suite du fil', () => applyMore(state.prefs, entry));
  }));

  $('#sheet-less-source').addEventListener('click', onEntry((entry) => {
    withUndo(`C’est noté : beaucoup moins de ${entry.source.name}, dès maintenant`, () => lessSource(state.prefs, entry.source.id), { lessSource: entry.source.id });
  }));

  $('#sheet-less-topic').addEventListener('click', onEntry((entry) => {
    const topics = topicsOf(entry, state.data.topics?.topicMinScore ?? 1).map(topicLabel);
    withUndo(`C’est noté : moins de ${topics.join(' et ') || 'ce sujet'}, dès maintenant`, () => lessKeywords(state.prefs, entry));
  }));

  $('#sheet-hide').addEventListener('click', onEntry((entry) => {
    // A group's id changes when a media joins it: hide its articles too.
    const ids = [entry.id, ...(entry.kind === 'group' ? entry.items.map((i) => i.id) : [])];
    ids.forEach((id) => state.hidden.add(id));
    savePrefs();
    const restore = takeOff([entry]);
    toast('Post masqué', {
      action: { label: 'Annuler', run: () => { ids.forEach((id) => state.hidden.delete(id)); savePrefs(); restore(); toast('Post rétabli'); } },
    });
  }));

  // Takes the paid articles off the feed on screen right away (« Annuler » puts them back);
  // the other feed follows when it is shown.
  $('#sheet-hide-paid').addEventListener('click', onEntry(() => {
    setHidePaid(true);
    const view = state.view;
    // A group keeps its free articles, as in the feed rebuilt later (withoutPaid).
    const restore = takeOff(isFeed(view) ? itemsMatching(isPaid) : []);
    toast('Articles payants masqués', {
      action: { label: 'Annuler', run: () => { setHidePaid(false); restore(); toast('Annulé'); } },
    });
  }));

  $('#sheet-follow').addEventListener('click', onEntry((entry) => {
    if (!entry.source) return;
    // Same answer as the « Suivre / Abonné » button of the profile page and of Découvrir.
    const following = isFollowed(entry.source, { strict: true });
    const account = accountFromSource(entry.source);
    // Unfollowing takes that account's cards off the screen, and « Annuler » puts them back.
    const restore = following ? takeOff(entriesOfSource(entry.source.id)) : null;
    setFollow(account, !following, { onUndo: restore });
  }));
}
