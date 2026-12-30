// =============================================================================
// DATA FILES (data/*.json)
// =============================================================================
// The catalogs (particles, materials, created particles, collision table, …) are JSON files in data/.
// Each page lists the files it needs in its <head> as <link rel="preload" … data-spacs-data="name">, so
// the browser fetches them while the page loads; the simulator starts once all have arrived (main.js).
// The help texts (data/glossary.json) are fetched only when a "?" is first tapped (help.js).
// build.js checks the files (ids, required fields, references between them) before every upload.
let PARTICLE_PRESETS = [];     // data/particles.json
let MATERIAL_PRESETS = [];     // data/materials.json
let SECONDARY_EMISSIONS = [];  // data/emissions.json
let CREATED_PARTICLES = {};    // data/created-particles.json
let PERIODIC_ELEMENTS = {};    // data/elements.json
let COLLISION_MATRIX = {};     // data/collision-matrix.json
let HUMAN_CODE_MAP = {};       // data/labels.json
let EXPERIMENTS = [];          // data/experiments.json
let DISCOVERIES = [];          // data/discoveries.json
let ALL_SPECIES = [];          // particles + materials
let SPECIES_BY_ID = new Map(); // O(1) lookup (called several times per frame) instead of a linear scan
let RARE_GOLD_IDS = new Set(); // created particles marked "rare": highlighted in gold

const DATA_FILE_TARGETS = {
  "particles": data => { PARTICLE_PRESETS = data; },
  "materials": data => { MATERIAL_PRESETS = data; },
  "emissions": data => { SECONDARY_EMISSIONS = data; },
  "created-particles": data => { CREATED_PARTICLES = data; },
  "elements": data => { PERIODIC_ELEMENTS = data; },
  "collision-matrix": data => { COLLISION_MATRIX = data; },
  "labels": data => { HUMAN_CODE_MAP = data; },
  "experiments": data => { EXPERIMENTS = data; },
  "discoveries": data => { DISCOVERIES = data; }
};

function fetchJSON(url, reviver) {
  return fetch(url, { credentials: "same-origin" }).then(response => {
    if (!response.ok) throw new Error(`${url.split("?")[0]}: HTTP ${response.status}`);
    return response.text();
  }).then(text => JSON.parse(text, reviver));
}

// The texts of the catalogs are put into the page's HTML. build.js refuses < > and " in them; if a file is uploaded
// without that check, look-alikes take their place, so that a text can never run as code. (The help texts contain HTML.)
const HTML_LOOKALIKES = { "<": "‹", ">": "›", "\"": "”" };
const plainTexts = (key, value) => (typeof value === "string" ? value.replace(/[<>"]/g, c => HTML_LOOKALIKES[c]) : value);

// Resolves once every data file of this page has been loaded
function loadSimulatorData() {
  const links = Array.from(document.querySelectorAll("link[data-spacs-data]"));
  return Promise.all(links.map(link => fetchJSON(link.href, plainTexts).then(data => {
    DATA_FILE_TARGETS[link.dataset.spacsData](data);
  }))).then(() => {
    ALL_SPECIES = [...PARTICLE_PRESETS, ...MATERIAL_PRESETS];
    SPECIES_BY_ID = new Map(ALL_SPECIES.map(s => [s.id, s]));
    RARE_GOLD_IDS = new Set(Object.keys(CREATED_PARTICLES).filter(id => CREATED_PARTICLES[id].rare));
  });
}

// Shown in place of the simulator when its data cannot be loaded
function showLoadError(err) {
  console.error(err);
  const box = document.createElement("div");
  box.className = "load-error";
  box.setAttribute("role", "alert");
  const title = document.createElement("h1");
  const text = document.createElement("p");
  const hint = document.createElement("p");
  if (location.protocol === "file:") {
    title.textContent = "Open 2D SPACS through a web server";
    text.textContent = "The simulator loads its data files (the data folder), which browsers do not allow for a page opened straight from disk.";
    hint.innerHTML = "In the app's folder run <code>node build.js serve</code> and open the address it prints, or use the app's GitHub Pages address.";
  } else {
    title.textContent = "The simulator could not load its data";
    text.textContent = String(err && err.message ? err.message : err);
    hint.textContent = "Check the connection, then reload the page.";
  }
  const reload = document.createElement("button");
  reload.className = "btn primary";
  reload.type = "button";
  reload.textContent = "Reload";
  reload.addEventListener("click", () => location.reload());
  const buttonRow = document.createElement("p");
  buttonRow.append(reload);
  box.append(title, text, hint, buttonRow);
  // The top bar stays (Home and the mode tabs work); its run controls would do nothing
  document.body.classList.replace("is-loading", "load-failed");
  document.querySelector(".workspace").replaceChildren(box);
  appStarted = true;
  initBackgroundPause();
  initNavigation();
  initTelegram();
}

