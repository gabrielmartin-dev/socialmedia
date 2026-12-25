// The « L'essentiel du jour » card, above the Actus feed, until « C'est lu » (back the next day).
// Redrawn with the feed only: like the feed, it never changes by itself on screen.

import { pickEssentiel, dayKey, ESSENTIEL_KEY } from '../essentiel.js';
import { isHidden } from '../rank.js';
import { groupLead, withoutPaid } from '../paywall.js';
import { $, h, toast } from './dom.js';
import { state, store, entriesFor, markOpened } from './store.js';
import { groupList, outletNames } from './cards.js';

function story(entry, n) {
  const lead = groupLead(entry.items);
  return h('li', {},
    h('details', {
      class: 'ess-story',
      onclick: (e) => {
        const link = e.target.closest('a[data-open-id]');
        if (!link) return;
        markOpened(link.dataset.openId);
        link.classList.add('opened');
      },
    },
    h('summary', {},
      h('span', { class: 'ess-n', 'aria-hidden': 'true', text: String(n) }),
      h('span', { class: 'ess-main' },
        h('strong', { text: lead.title }),
        h('small', { text: `${entry.items.length} médias · ${outletNames(entry.items, 2)}` })),
      h('span', { class: 'chevron', 'aria-hidden': 'true', text: '›' })),
    groupList(entry.items)));
}

export function renderEssentiel() {
  const root = $('#essentiel');
  const today = dayKey();
  const wanted = !state.feeds.actus.topic && store.get(ESSENTIEL_KEY, null) !== today;
  const entries = wanted ? entriesFor('actus').filter((e) => !isHidden(e, state.hidden)) : [];
  const stories = pickEssentiel(state.hidePaid ? withoutPaid(entries).entries : entries);
  root.hidden = !stories.length;
  if (!stories.length) { root.replaceChildren(); return; }
  root.replaceChildren(
    h('h2', { id: 'essentiel-title', text: 'L’essentiel du jour' }),
    h('ol', {}, stories.map((e, i) => story(e, i + 1))),
    h('div', { class: 'ess-foot' },
      h('span', { text: 'Les sujets repris par le plus de médias' }),
      h('button', {
        class: 'follow-btn', type: 'button', text: 'C’est lu',
        onclick: () => {
          store.set(ESSENTIEL_KEY, today);
          renderEssentiel();
          toast('Tu es à jour. À demain !', { action: { label: 'Annuler', run: () => { store.set(ESSENTIEL_KEY, null); renderEssentiel(); } } });
        },
      })),
  );
}
