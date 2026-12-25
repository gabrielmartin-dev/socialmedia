// Entry point: wires the modules of public/app/ together and boots the app.

import { actions } from './app/actions.js';
import { state, initStore } from './app/store.js';
import { initFeeds, renderAllFeeds } from './app/feed.js';
import { loadFirstData, loadLive, applyData } from './app/live.js';
import { initSheet, openSheet } from './app/sheet.js';
import { initDiscover, renderDiscover } from './app/discover.js';
import { $ } from './app/dom.js';
import { initProfile, openProfile, resumeProfile, renderProfileFollow } from './app/profile.js';
import { initThread, openThread, resumeThread } from './app/thread.js';
import { initReels } from './app/reels.js';
import { initTabs } from './app/tabs.js';
import { initRefresh, refresh, showLoaded } from './app/refresh.js';
import { initFresh, checkForNew, offerNew, renderStatusBar } from './app/fresh.js';
import { initInfoSheet } from './app/infosheet.js';
import { initInstall } from './app/install.js';
import { initSettings } from './app/settings.js';
import { switchView } from './app/tabs.js';
import { initBars } from './app/bars.js';
import { initViewport } from './app/viewport.js';
import { initRestore, beginRestore, finishRestore } from './app/restore.js';
import { initDesktop, renderSide } from './app/desktop.js';
import { initBookmarks, resumeBookmarks } from './app/bookmarks.js';

actions.openProfile = openProfile;
actions.openSheet = openSheet;
actions.openThread = openThread;
actions.resumeProfile = resumeProfile;
actions.resumeThread = resumeThread;
actions.resumeBookmarks = resumeBookmarks;
actions.afterFollow = () => {
  if (state.view === 'discover') renderDiscover();
  if (state.view === 'profile') renderProfileFollow();
  renderSide();
};

actions.switchView = switchView;
actions.refresh = refresh;
actions.afterLongAbsence = checkForNew;

initStore();
initFeeds();
initSheet();
initDiscover();
// Before the profile and the thread: their popstate handlers must run after this one (a profile
// or thread opened from the Signets page goes back to it).
initBookmarks();
initProfile();
initThread();
initReels();
initTabs();
initRefresh();
initInfoSheet();
initInstall();
initSettings();
initBars();
initViewport();
initRestore();
initDesktop();
initFresh({ apply: (data) => { applyData(data); showLoaded(); renderSide(); } });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // updateViaCache 'none': sw.js is always revalidated, so a new deployment is noticed
  // (and re-checked each time the app comes back to the foreground).
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
    });
  }).catch(() => {});

  // A new deployment's service worker takes over, but this page still runs the old
  // CSS/JS. On the home-screen app (iOS), the page is resumed rather than reloaded, so
  // without this the update would only show after the app is force-quit. The page is
  // never reloaded while it is on screen (the update is often found right as the app comes
  // back to the foreground, and the post being read would vanish): only once it goes to
  // the background, and restore.js then puts back the same posts at the same place.
  if (navigator.serviceWorker.controller) {
    let pending = false;
    const reload = () => { pending = false; location.reload(); };
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (pending) return;
      pending = true;
      if (document.hidden) reload();
      else document.addEventListener('visibilitychange', () => { if (document.hidden && pending) reload(); }, { once: true });
    });
  }
}

await loadFirstData(offerNew);
beginRestore();
renderAllFeeds();
finishRestore(switchView);
renderStatusBar();
renderSide();
loadLive(); // background: the collected data is already displayed
