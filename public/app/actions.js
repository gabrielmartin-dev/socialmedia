// Late-bound entry points, assigned once in app.js. They let the feed cards, the reels
// and the account lists open a profile / the options sheet without importing the
// modules that render those (which would make the import graph circular).

const unset = (name) => () => { throw new Error(`actions.${name} is not wired`); };

export const actions = {
  openProfile: unset('openProfile'),
  openSheet: unset('openSheet'),
  openThread: unset('openThread'),
  /** Back from a profile / thread opened on top of the other one: show it again as it was. */
  resumeProfile: unset('resumeProfile'),
  resumeThread: unset('resumeThread'),
  resumeBookmarks: unset('resumeBookmarks'),
  /** Called after a follow / unfollow, to refresh the screens that show it. */
  afterFollow: () => {},
  /** Switch tab / refresh the feeds (used by the empty-state buttons). */
  switchView: unset('switchView'),
  refresh: unset('refresh'),
  /** Called after a bookmark is added / removed, to refresh the screens that show the count or the list. */
  afterSavedChange: () => {},
  /** Called when the app comes back after a long absence. */
  afterLongAbsence: () => {},
};
