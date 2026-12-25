// Words and similarity of titles, shared by the collector (« N médias en parlent ») and the app
// (affaires suivies, see dossiers.js). No Node API here.

import { normalize } from './norm.js';

const STOPWORDS = new Set(`
a au aux avec ce ces cet cette dans de des du elle elles en et eux il ils je la le les leur leurs lui ma mais me meme
mes moi mon ne nos notre nous on ou par pas pour qu que qui sa se ses son sur ta te tes toi ton tu un une vos votre vous
c d j l m n s t y ete etre avoir fait faire plus moins tres tout tous toute toutes sans sous apres avant entre contre
comme quand alors ainsi aussi donc car si non oui deja encore depuis chez vers selon face lors pendant dont ni
est sont sera ont avait etait va vont peut doit faut cela ceci celui celle ceux celles quoi quel quelle quels quelles
the of and to in for on with is are video direct live exclusif exclusive info infos
`.trim().split(/\s+/));

/**
 * Significant word tokens, for similarity comparisons. With `stem` (story matching): numbers
 * of 2 digits or more are kept (« 49.3 » → 49, 3 is dropped, « 20 ans » → 20), a final
 * s / x is removed from words of 5 letters or more and words are cut to 7 letters, so that
 * « grève » = « grèves » and « manifestants » = « manifestation ».
 */
export function tokens(s, { stem = false } = {}) {
  const words = normalize(s).split(/[^a-z0-9]+/);
  if (!stem) return words.filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return words
    .filter((w) => (/^\d+$/.test(w) ? w.length >= 2 : w.length >= 3 && !STOPWORDS.has(w)))
    .map((w) => (/^\d+$/.test(w) ? w : (w.length > 4 ? w.replace(/[sx]$/, '') : w).slice(0, 7)));
}

export function jaccard(a, b) {
  const A = a instanceof Set ? a : new Set(a);
  const B = b instanceof Set ? b : new Set(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}
