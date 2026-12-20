// =============================================================================
// SCIENCE HELP POPUP ("?" buttons, Viewport B guide, tapped detector tracks)
// =============================================================================
// The texts are in data/glossary.json, fetched the first time one is needed: pressing a "?" starts the
// download, and if it has not arrived by the time the popup opens, the popup says "Loading…" briefly.
let SCIENCE_GLOSSARY = null;
let glossaryPromise = null;
let glossaryWaitId = 0; // the popup waiting for the texts; closing it or asking for another cancels the wait

function loadGlossary() {
  if (!glossaryPromise) {
    const url = document.querySelector('meta[name="spacs-glossary"]').content;
    glossaryPromise = fetchJSON(url).then(data => {
      // A body with line breaks is stored as a list of lines
      for (const entry of Object.values(data)) {
        if (Array.isArray(entry.body)) entry.body = entry.body.join("\n");
      }
      SCIENCE_GLOSSARY = data;
      return data;
    }, err => {
      glossaryPromise = null; // the next tap tries again
      throw err;
    });
  }
  return glossaryPromise;
}

// Calls show(glossary) at once when the texts are loaded; otherwise the popup first says "Loading…"
function withGlossary(show) {
  const waitId = ++glossaryWaitId;
  if (SCIENCE_GLOSSARY) {
    show(SCIENCE_GLOSSARY);
    return;
  }
  showScienceHelpCard("#38bdf8", "Scientific Guide", "Loading…", "");
  loadGlossary().then(glossary => {
    if (waitId === glossaryWaitId) show(glossary);
  }, () => {
    if (waitId === glossaryWaitId) {
      showScienceHelpCard("#fb7185", "Scientific Guide", "Not available right now",
        "The explanations could not be loaded. Check the connection and tap the <strong>?</strong> again.");
    }
  });
}

function initHelp() {
  registerPopup("scienceHelpModal", closeScienceHelpModal);
  // A finger or mouse button going down on a "?" starts the download before the tap is complete
  document.addEventListener("pointerdown", e => {
    if (!SCIENCE_GLOSSARY && e.target.closest?.(".help-q-btn, .help-pill-btn, #vpBGuideFooter")) {
      loadGlossary().catch(() => {});
    }
  }, { capture: true, passive: true });
}

// Shared by the glossary popup and the tapped-track inspector: accent-coloured header + body.
function showScienceHelpCard(accent, catText, titleText, bodyHtml) {
  const card = document.getElementById("scienceHelpCard");
  const catEl = document.getElementById("scienceHelpCat");
  const titleEl = document.getElementById("scienceHelpTitle");

  card.style.borderTopColor = accent;
  catEl.textContent = catText;
  catEl.style.color = accent;
  catEl.style.background = `${accent}22`;
  catEl.style.border = `1px solid ${accent}66`;

  titleEl.textContent = titleText;
  titleEl.style.color = accent;

  document.getElementById("scienceHelpBody").innerHTML = bodyHtml;
  document.getElementById("scienceHelpModal").classList.remove("hidden");
}

// extraHtml goes under the text (a discovery badge's "found or not" and "how to find it")
function openScienceHelpModal(key, extraHtml = "") {
  withGlossary(glossary => {
    const entry = glossary[key] || glossary.detector_overview;
    showScienceHelpCard(entry.color || "#38bdf8", entry.cat || "Scientific Guide", entry.title, entry.body.replace(/\n/g, "<br>") + extraHtml);
  });
}

function closeScienceHelpModal() {
  glossaryWaitId++;
  document.getElementById("scienceHelpModal").classList.add("hidden");
}
