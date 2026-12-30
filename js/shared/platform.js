// =============================================================================
// 2D SPACS — PLATFORM: STORAGE, POPUPS & TELEGRAM MINI APP (all three pages)
// =============================================================================
// Loaded first on every page. The page's own scripts, loaded after this one, fill in pageHooks with
// what only they know (pausing a run, remembering selections, whether a reload would lose anything).
const PAGE = document.body.dataset.page; // "welcome" | "acceleration" | "colliding"

const pageHooks = {
  pauseForBackground() {},           // the app left the screen (another tab or app, Telegram minimized, phone locked)
  saveSession() {},                  // the page is being left or hidden: remember what carries over to the other pages
  restartMode() {},                  // the tab of the mode already open was pressed: start it from rest
  canReloadSafely() { return true; }, // nothing on this page would be lost by reloading it for a new version
  telegramReady() {}                  // inside Telegram, once its script is ready (the mode pages sync discoveries)
};

// True when obj itself has this key. (obj[key] alone also finds the words every object has, such as "constructor";
// Object.hasOwn is missing on iPhones before iOS 15.4.)
const hasKey = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

// ---- Storage --------------------------------------------------------------------------------------
// localStorage is kept across visits (graphics quality, sound); sessionStorage only while the app stays open in
// this tab or Telegram window, across its three pages (selections, discoveries, the page change under way).
function storageGet(key) {
  try { return localStorage.getItem(key); } catch (err) { return null; }
}
function storageSet(key, value) {
  try { localStorage.setItem(key, value); } catch (err) { /* private mode: not remembered */ }
}
function sessionGetJSON(key) {
  try {
    return JSON.parse(sessionStorage.getItem(key) || "null");
  } catch (err) {
    return null;
  }
}
function sessionSetJSON(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // private mode or storage full: not remembered
  }
}

// ---- Popups ---------------------------------------------------------------------------------------
// Every popup is a .science-modal-backdrop. One that does more than hide itself when closed registers
// its close function, so that "close all" (Back, Escape) runs it too.
const MODAL_IDS = Array.from(document.querySelectorAll(".science-modal-backdrop"), el => el.id);
const MODAL_ELEMENTS = MODAL_IDS.map(id => document.getElementById(id));
const popupClosers = new Map();

function registerPopup(id, close) {
  popupClosers.set(id, close);
}

function anyModalOpen() {
  return MODAL_ELEMENTS.some(el => !el.classList.contains("hidden"));
}

function closeAllModals() {
  for (const el of MODAL_ELEMENTS) {
    const close = popupClosers.get(el.id);
    if (close) close();
    else el.classList.add("hidden");
  }
}

// A popup that opens starts at its top and takes the keyboard, its ✕ first. The page behind it is "inert" (Tab and
// screen readers skip it) until the last popup has closed; then the keyboard is back where it was before.
function initPopupFocus() {
  const pageParts = Array.from(document.body.children).filter(el => !MODAL_ELEMENTS.includes(el) && el.tagName !== "SCRIPT");
  const openPopups = new Set();
  let focusBefore = null;
  const watcher = new MutationObserver(() => {
    const wasOpen = openPopups.size > 0;
    for (const el of MODAL_ELEMENTS) {
      const isOpen = !el.classList.contains("hidden");
      if (isOpen === openPopups.has(el)) continue;
      if (!isOpen) {
        openPopups.delete(el);
        continue;
      }
      if (openPopups.size === 0) focusBefore = document.activeElement;
      openPopups.add(el);
      el.querySelectorAll(".science-modal-card, .chart-modal-card, .science-modal-body").forEach(part => { part.scrollTop = 0; });
      el.querySelector(".science-modal-close").focus({ preventScroll: true });
    }
    const nowOpen = openPopups.size > 0;
    if (nowOpen === wasOpen) return;
    for (const part of pageParts) part.inert = nowOpen;
    if (!nowOpen) focusBefore?.focus({ preventScroll: true });
  });
  for (const el of MODAL_ELEMENTS) watcher.observe(el, { attributes: true, attributeFilter: ["class"] });
}

// ---- Animations. Visual only: the state changes at once, exactly as without them. ----
// Durations match the CSS (css/base.css "POPUPS", css/welcome.css)
const ANIM_MS = Object.freeze({ modeBurst: 300, popupClose: 160 });
const animTimers = new WeakMap();

function reducedMotion() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Adds a CSS class that plays an animation, and takes it off again when the animation is over
function playAnimationClass(el, cls, ms) {
  clearTimeout(animTimers.get(el)?.[cls]);
  el.classList.remove(cls);
  void el.offsetWidth; // restarts the animation if the class was already on
  el.classList.add(cls);
  const timers = animTimers.get(el) || {};
  timers[cls] = setTimeout(() => el.classList.remove(cls), ms);
  animTimers.set(el, timers);
}

function stopAnimationClass(el, cls) {
  clearTimeout(animTimers.get(el)?.[cls]);
  el.classList.remove(cls);
}

// Popups open with a CSS animation of their own. Closing one adds "closing" for a short fade-out:
// it stays visible but ignores clicks, and the app already treats it as closed (it has .hidden).
function watchPopupsForCloseAnimation() {
  const watcher = new MutationObserver(records => {
    for (const rec of records) {
      const el = rec.target;
      const wasHidden = /(^|\s)hidden(\s|$)/.test(rec.oldValue || "");
      const isHidden = el.classList.contains("hidden");
      if (isHidden && !wasHidden && !reducedMotion()) playAnimationClass(el, "closing", ANIM_MS.popupClose);
      else if (!isHidden && wasHidden) stopAnimationClass(el, "closing");
    }
  });
  for (const id of MODAL_IDS) {
    watcher.observe(document.getElementById(id), { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  }
}

// ---- Leaving the app ------------------------------------------------------------------------------
// Another tab or app, Telegram minimized, phone locked, or another page of the app: a running
// simulation pauses (it stays paused on return, with a note in the status line, so nothing runs on
// unseen) and the selections are remembered for the other pages.
function initBackgroundPause() {
  const leave = () => {
    pageHooks.pauseForBackground();
    pageHooks.saveSession();
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
  window.addEventListener("pagehide", leave);
}

function launchedInsideTelegram() {
  if (/[#?&]tgWebApp(Data|Version|Platform)=/.test(location.href)) return true;
  if (typeof window.TelegramWebviewProxy !== "undefined" || window.Telegram?.WebApp?.initData) return true;
  try {
    // telegram-web-app.js keeps the launch data across reloads. In an ordinary browser it keeps an empty "{}", so
    // only the data themselves count, not that the entry is there (index.html has the same test).
    return /"tgWebApp(Data|Version|Platform)"/.test(sessionStorage.getItem("__telegram__initParams") || "");
  } catch (err) {
    return false;
  }
}

// =============================================================================
// 12. TELEGRAM MINI APP INTEGRATION
// =============================================================================
// telegram-web-app.js loads async, so this runs once both it and the app have started. In an
// ordinary browser the script reports the platform "unknown" and everything here except ready()
// is skipped. Each call is gated on the WebApp API version that introduced it, so older Telegram
// apps simply leave out what they do not have.
const APP_BACKGROUND_HEX = "#060a12";
let appStarted = false;
let telegramInitDone = false;
let telegramBackButtonActive = false;
let telegramBackButtonShown = null;

function telegramWebApp() {
  const webApp = window.Telegram?.WebApp;
  return webApp && webApp.platform && webApp.platform !== "unknown" ? webApp : null;
}

function telegramSupports(version) {
  const webApp = telegramWebApp();
  return Boolean(webApp && typeof webApp.isVersionAtLeast === "function" && webApp.isVersionAtLeast(version));
}

// Haptic feedback on phones inside Telegram; does nothing anywhere else.
//   haptic("impact", "light" | "medium" | "heavy" | "rigid" | "soft")
//   haptic("notification", "success" | "warning" | "error")
//   haptic("selection")
function haptic(type, style) {
  if (!telegramSupports("6.1")) return;
  const feedback = telegramWebApp().HapticFeedback;
  try {
    if (type === "impact") feedback.impactOccurred(style || "light");
    else if (type === "notification") feedback.notificationOccurred(style || "success");
    else feedback.selectionChanged();
  } catch (err) {
    // haptics are a nicety; never let them interrupt the app
  }
}

function syncTelegramBackButton() {
  if (!telegramBackButtonActive) return;
  const show = PAGE !== "welcome" || anyModalOpen(); // a mode page: Back leads home
  if (show === telegramBackButtonShown) return;
  telegramBackButtonShown = show;
  if (show) telegramWebApp().BackButton.show();
  else telegramWebApp().BackButton.hide();
}

function handleTelegramBack() {
  haptic("selection");
  if (anyModalOpen()) closeAllModals();
  else goHome();
}

function initTelegram() {
  const webApp = window.Telegram?.WebApp;
  if (!appStarted || telegramInitDone || !webApp) return;
  telegramInitDone = true;
  if (typeof webApp.ready === "function") webApp.ready(); // the app is built: Telegram can show it
  if (!telegramWebApp()) return; // opened in an ordinary browser

  try {
    webApp.expand(); // use the full height instead of the half-height sheet
    if (telegramSupports("7.7")) webApp.disableVerticalSwipes(); // a downward swipe scrolls the app instead of closing it
    if (telegramSupports("6.9")) webApp.setHeaderColor(APP_BACKGROUND_HEX);
    if (telegramSupports("6.1")) webApp.setBackgroundColor(APP_BACKGROUND_HEX);
    if (telegramSupports("7.10")) webApp.setBottomBarColor(APP_BACKGROUND_HEX);
  } catch (err) {
    // cosmetic only
  }

  // Telegram 8.0+ can minimize a Mini App while the chat list stays usable: treat that as "in the background"
  // … and reopening it is a good moment to look for a newer upload (update-check.js)
  if (telegramSupports("8.0") && typeof webApp.onEvent === "function") {
    webApp.onEvent("deactivated", () => {
      pageHooks.pauseForBackground();
      pageHooks.saveSession();
    });
    webApp.onEvent("activated", () => checkForUpdate());
  }

  // "Settings" in the Mini App's ⋯ menu opens the settings (sound and graphics quality)
  if (telegramSupports("7.0")) {
    webApp.SettingsButton.onClick(openSettingsModal);
    webApp.SettingsButton.show();
  }

  // Telegram's own Back button (top left; Android's back key also presses it) replaces the Home button.
  // On a mode page it closes a popup or returns home; on the welcome page it only closes a popup.
  if (telegramSupports("6.1")) {
    telegramBackButtonActive = true;
    webApp.BackButton.onClick(handleTelegramBack);
    document.getElementById("btnHome")?.classList.add("hidden");
    const popupWatcher = new MutationObserver(syncTelegramBackButton);
    for (const id of MODAL_IDS) {
      popupWatcher.observe(document.getElementById(id), { attributes: true, attributeFilter: ["class"] });
    }
    syncTelegramBackButton();
  }

  pageHooks.telegramReady();
}
document.getElementById("tgWebAppScript")?.addEventListener("load", initTelegram);
