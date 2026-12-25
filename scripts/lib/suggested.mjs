// Entries of the accounts that are only suggested (« suggested » in the config): most people
// never see them, so they are published in their own file (suggested.json), which the app
// loads for Découvrir, a suggested account's profile, or once such an account is followed.

// A video found by hashtag is shown whoever its author is: it stays in the main file.
const onlySuggested = (e) => (e.kind === 'group' ? e.items.every(onlySuggested) : !!e.source?.suggested && !e.tag);

/** { main, suggested }: a group stays whole in `main` as soon as one of its articles is from a followed source. */
export function splitSuggested(entries) {
  return { main: entries.filter((e) => !onlySuggested(e)), suggested: entries.filter(onlySuggested) };
}

/** Splits { actus, tech, videos } (full documents) into the main documents and the suggested one. */
export function splitDocs(docs) {
  const main = {};
  const suggested = {};
  for (const [feed, doc] of Object.entries(docs)) {
    const s = splitSuggested(doc.entries);
    main[feed] = { ...doc, entries: s.main };
    suggested[feed] = { entries: s.suggested };
  }
  return { main, suggested };
}
