// =============================================================================
// 2D SPACS — WELCOME PAGE (index.html)
// =============================================================================
// The two cards open the Acceleration and Colliding pages, the button below them the settings (sound and
// graphics).
// While this page is open the mode pages and their files are fetched in the background (the list is
// written by build.js), so the chosen mode opens at once. Deep links (?screen=colliding, Telegram's
// startapp=colliding) are followed by the small script in index.html's <head>, before anything is drawn.

// Choosing a mode: the card lights up and a glow in its colour spreads from it while the rest of the page
// fades; the simulator then slides in (css/base.css, "PAGE CHANGES"). The card stays lit until the page
// changes (navigation.js takes it off if the page change does not happen).
function playEnterModeAnimation(card) {
  if (reducedMotion()) return;
  const r = card.getBoundingClientRect();
  const burst = document.createElement("div");
  burst.className = `mode-burst ${card.dataset.enterMode === "colliding" ? "collide" : "accel"}`;
  burst.setAttribute("aria-hidden", "true");
  burst.style.left = `${Math.round(r.left + r.width / 2)}px`;
  burst.style.top = `${Math.round(r.top + r.height / 2)}px`;
  document.body.appendChild(burst);
  setTimeout(() => burst.remove(), ANIM_MS.modeBurst);
  card.classList.add("chosen");
}

// Puts the mode pages and their files in the browser cache (skipped with the browser's Data Saver on)
function prefetchModePages() {
  const list = document.getElementById("spacsPrefetch");
  if (!list || navigator.connection?.saveData) return;
  let urls = [];
  try {
    urls = JSON.parse(list.textContent);
  } catch (err) {
    return;
  }
  for (const url of urls) {
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = url;
    if (/\.json(\?|$)/.test(url)) {
      link.as = "fetch";
      link.crossOrigin = "anonymous"; // the same kind of request as the simulator's own (js/sim/data.js)
    }
    document.head.appendChild(link);
  }
}

function startWelcomePage() {
  appStarted = true;
  document.querySelectorAll("[data-enter-mode]").forEach(card => {
    card.addEventListener("click", () => {
      haptic("selection");
      playEnterModeAnimation(card);
      enterMode(card.dataset.enterMode);
    });
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") closeAllModals();
  });
  initQuality();
  initSound();
  initBackgroundPause();
  watchPopupsForCloseAnimation();
  initPopupFocus();
  initNavigation();
  initTelegram();

  const whenIdle = () => (window.requestIdleCallback ? requestIdleCallback(prefetchModePages, { timeout: 3000 }) : setTimeout(prefetchModePages, 1200));
  if (document.readyState === "complete") whenIdle();
  else window.addEventListener("load", whenIdle, { once: true });
}

startWelcomePage();
