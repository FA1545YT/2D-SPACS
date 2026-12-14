// =============================================================================
// 2D SPACS — PAGE NAVIGATION: WELCOME (index.html) → ACCELERATION ⇄ COLLIDING (all three pages)
// =============================================================================
// The app is three pages: the welcome page and one page per mode. The welcome page's cards open a mode,
// the mode tabs switch between the two modes, and Back (browser, Android or Telegram) and the Home button
// return to the welcome page; Back first closes an open popup.
//
// Outside Telegram a mode page is a new browser-history entry after the welcome page, and a mode tab
// replaces it with the other mode, so Back always leads to the welcome page. Inside Telegram its own Back
// button is used (platform.js) and each page replaces the one before.
//
// Each page change leaves a note in sessionStorage ("spacs.nav") for the page that arrives: which change
// it was, for its animation (css/base.css "PAGE CHANGES"), and whether the welcome page is the history
// entry behind it. The <head> of every page reads the note into window.spacsArrival.
//
// The page being left plays its part of the animation first, and the next page is opened when it is over:
// from that moment until the next page is ready, the browser shows this page as it is, without motion.
const NAV_TOKEN_KEY = "spacs.nav";
const PAGE_URLS = Object.freeze({ welcome: "./", acceleration: "acceleration.html", colliding: "colliding.html" });
const LAUNCH_PARAMS = ["screen", "tgWebAppStartParam"]; // a deep link opens its mode once, not on every return home

let leavingPage = false;     // a page change has started: further taps are ignored
let popupBackPending = false; // a popup's history entry is being removed (see initPopupHistory)
let leaveTimer = 0;

// How long the page being left animates before the next one is opened (css/base.css, "PAGE CHANGES")
const LEAVE_MS = Object.freeze({ enter: 240, switch: 150, home: 180 });
const LEAVE_GIVE_UP_MS = 4000; // the next page has not opened by then (slow or no connection): this one comes back

function useBrowserHistory() {
  return !launchedInsideTelegram() && typeof history.pushState === "function";
}

// Keeps Telegram's launch data (in the #hash) and other parameters (e.g. ?quality=low) on every page
function pageUrl(page) {
  const params = new URLSearchParams(location.search);
  for (const name of LAUNCH_PARAMS) params.delete(name);
  const query = params.toString();
  return `${PAGE_URLS[page]}${query ? `?${query}` : ""}${location.hash}`;
}

function setNavToken(kind, extra) {
  sessionSetJSON(NAV_TOKEN_KEY, { kind, t: Date.now(), ...extra });
}

function leavePage() {
  leavingPage = true;
  pageHooks.saveSession();
}

// Plays the leaving animation (<html data-leaving="enter|switch|home">), then opens the next page
function leaveThen(kind, openNextPage) {
  if (reducedMotion()) {
    openNextPage();
    return;
  }
  document.documentElement.setAttribute("data-leaving", kind);
  clearTimeout(leaveTimer);
  leaveTimer = setTimeout(() => {
    openNextPage();
    leaveTimer = setTimeout(cancelLeave, LEAVE_GIVE_UP_MS);
  }, LEAVE_MS[kind]);
}

// This page is in use again: the next page did not open, or the browser brought this one back from its
// memory (Back, Forward)
function cancelLeave() {
  clearTimeout(leaveTimer);
  leavingPage = false;
  document.documentElement.removeAttribute("data-leaving");
  document.querySelectorAll(".welcome-card.chosen").forEach(card => card.classList.remove("chosen"));
  if (PAGE !== "welcome") document.body.dataset.mode = PAGE;
}

// Welcome cards: the mode page becomes the next history entry, so Back returns to the welcome page
function enterMode(mode) {
  if (leavingPage) return;
  uiSound("navigate");
  leavePage();
  const push = useBrowserHistory();
  setNavToken("enter", { welcomeBehind: push });
  leaveThen("enter", () => {
    if (push) location.assign(pageUrl(mode));
    else location.replace(pageUrl(mode));
  });
}

// Mode tabs: the other mode takes this page's place in the history (one entry for both modes, so Back
// still returns to the welcome page). The tab of the mode already open starts it from rest.
function switchMode(mode) {
  if (leavingPage) return;
  if (mode === PAGE) {
    uiSound("reset");
    pageHooks.restartMode();
    return;
  }
  uiSound("navigate");
  leavePage();
  setNavToken("switch", { welcomeBehind: Boolean(history.state?.spacsWelcomeBehind) });
  document.body.dataset.mode = mode; // its tab lights up at once
  leaveThen("switch", () => location.replace(pageUrl(mode)));
}

// Home button, Telegram's Back button
function goHome() {
  if (PAGE === "welcome" || leavingPage) return;
  uiSound("back");
  leavePage();
  setNavToken("home");
  // The welcome page is the history entry before this one (before this one and an open popup's entry)
  const steps = useBrowserHistory() && history.state?.spacsWelcomeBehind
    ? (history.state.spacsPopup && !popupBackPending ? 2 : 1)
    : 0;
  leaveThen("home", () => {
    if (steps) history.go(-steps);
    else location.replace(pageUrl("welcome"));
  });
}

// Back with a popup open closes the popup and stays on the page: while a popup is open the page has one
// more history entry of its own, which closing the popup removes again (outside Telegram)
function initPopupHistory() {
  let ignoreNextPopstate = false;
  const stepBack = () => {
    ignoreNextPopstate = true;
    popupBackPending = true;
    history.back();
  };
  if (history.state?.spacsPopup) stepBack(); // reloaded while a popup was open: back onto the page's own entry
  const sync = () => {
    const open = anyModalOpen();
    if (open && !history.state?.spacsPopup) {
      history.pushState({ ...history.state, spacsPopup: true }, "");
    } else if (!open && history.state?.spacsPopup && !popupBackPending && !leavingPage) {
      stepBack();
    }
  };
  const watcher = new MutationObserver(sync);
  for (const el of MODAL_ELEMENTS) watcher.observe(el, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("popstate", () => {
    popupBackPending = false;
    if (ignoreNextPopstate) {
      ignoreNextPopstate = false;
      return;
    }
    if (anyModalOpen()) closeAllModals();
  });
}

// The browser's own Back and Forward buttons: tell the arriving page which change it is (its animation)
function noteBrowserNavigation(e) {
  const activation = e.activation;
  if (!activation?.entry?.url || activation.navigationType === "reload") return;
  const pending = sessionGetJSON(NAV_TOKEN_KEY);
  if (pending && Date.now() - pending.t < 10000) return; // one of the page changes above
  const toMode = /(acceleration|colliding)\.html$/.test(new URL(activation.entry.url).pathname);
  setNavToken(!toMode ? "home" : PAGE === "welcome" ? "enter" : "switch");
}

function initNavigation() {
  // Arrived from the welcome page or the other mode: remember with this history entry whether the welcome
  // page is the entry behind it (a reload, Back or Forward keeps it)
  const arrival = window.spacsArrival;
  if (PAGE !== "welcome" && arrival && typeof arrival.welcomeBehind === "boolean" && useBrowserHistory()) {
    history.replaceState({ ...history.state, spacsWelcomeBehind: arrival.welcomeBehind }, "");
  }
  document.getElementById("btnHome")?.addEventListener("click", goHome);
  document.querySelectorAll(".tab-btn[data-mode]").forEach(tab => {
    if (tab.dataset.mode === PAGE) tab.setAttribute("aria-current", "page");
    tab.addEventListener("click", () => {
      haptic("selection");
      switchMode(tab.dataset.mode);
    });
  });
  // A page kept in memory by the browser (Back, Forward) is usable again when it comes back
  window.addEventListener("pageshow", e => {
    if (e.persisted) cancelLeave();
  });
  window.addEventListener("pageswap", noteBrowserNavigation);
  if (PAGE !== "welcome" && useBrowserHistory()) initPopupHistory();
}

