# 2D SPACS v0.43beta — three pages

2D SPACS (Synchrotron Particle Accelerator & Collider Simulation) used to be one 355 KB HTML file (v0.36beta). It is now
three pages that share their styles and scripts, with every catalog (particles, materials, collision
table, help texts, …) in its own JSON file:

| Page | What it is | First visit (compressed, as GitHub Pages sends it) |
|---|---|---|
| `index.html` | Welcome page: pick a mode | 22 KB (the single file was 99 KB) |
| `acceleration.html` | Acceleration Mode | 87 KB |
| `colliding.html` | Colliding Mode | 102 KB |

While the welcome page is open, the browser fetches the mode pages in the background (skipped when the
phone's Data Saver is on), so the chosen mode opens at once. The help texts behind the "?" buttons
(9 KB) are fetched the first time one is pressed.

The drawing and the controls are the same as in the single-file v0.36beta. The physics data and rules were
checked against the reference data of December 2026 (CODATA 2022, PDG 2026, AME2020) and corrected where
they were out of date or wrong: see [11. Data sources](#11-data-sources).

---

## Contents

1. [The folder](#1-the-folder)
2. [After every change: `node build.js`](#2-after-every-change-node-buildjs)
3. [Trying it on your computer or phone](#3-trying-it-on-your-computer-or-phone)
4. [Adding a material](#4-adding-a-material)
5. [Adding a particle, an experiment, a discovery or a help text](#5-adding-a-particle-an-experiment-a-discovery-or-a-help-text)
6. [The other data files](#6-the-other-data-files)
7. [Editing the pages, styles and scripts](#7-editing-the-pages-styles-and-scripts)
8. [Publishing on GitHub Pages](#8-publishing-on-github-pages)
9. [Telegram: the Mini App link and start links](#9-telegram-the-mini-app-link-and-start-links)
10. [How the app behaves](#10-how-the-app-behaves)
11. [Data sources](#11-data-sources)

---

## 1. The folder

```
index.html            welcome page
acceleration.html     Acceleration Mode page
colliding.html        Colliding Mode page
build.js              checks the data and updates the pages (section 2); not used by the app itself
README.md             this file

css/
  base.css            every page: colours, buttons, popups, page-change animations
  welcome.css         welcome page
  simulator.css       both mode pages

data/                 the catalogs — edit these to add things (sections 4–6)
  particles.json          particles for beams and projectiles (electron, proton, …)
  materials.json          materials for the Material Sphere and as projectiles (ions, molecules, clusters, grains)
  experiments.json        the preset experiments of Colliding Mode
  discoveries.json        the rare particles and elements of the discovery tracker
  glossary.json           the help texts behind every "?" and every detector track
  emissions.json          secondary radiation shown during acceleration
  created-particles.json  particles a collision can create, their decays and detector layer
  collision-matrix.json   what a collision makes, by pair family and energy regime
  labels.json             readable names for the code words (families, regimes, detector layers, …)
  elements.json           element symbols and names, Z = 1 … 122

icons/                tab and home-screen icons

js/
  shared/             every page
    platform.js           storage, popups, Telegram Mini App (Back button, ⋯ menu, ready/expand)
    settings.js           graphics quality High / Medium / Low and the settings popup
    navigation.js         page changes: cards, mode tabs, Home, Back
    update-check.js       notices a new upload and loads it (section 10)
  welcome.js          welcome page
  sim/                both mode pages: the shared simulator (state, physics step, drawing, readouts,
                      charts, export, help popup, audio, data loading)
  acceleration/       Acceleration Mode only: beam.js (physics), draw.js (drawing), mode.js (controls)
  colliding/          Colliding Mode only: collision.js (collisions, event log), detector.js (drawing), mode.js
```

Each page loads its scripts in a fixed order (see the `<script>` lines at the end of its `<head>`).

---

## 2. After every change: `node build.js`

`build.js` needs [Node.js](https://nodejs.org) 18 or newer and nothing else (no `npm install`).
Open a terminal in this folder and run:

```bash
node build.js
```

It first **checks** all the data files and pages. If something is wrong it lists every problem, with
the file, the entry and what to fix, and changes nothing. Otherwise it **updates the three pages**:

- every link to a file of the app gets `?v=<fingerprint>`, so after an upload, browsers and Telegram
  download exactly the files that changed and keep the rest from their cache;
- `<meta name="spacs-build">` gets a fingerprint of the whole app, which open pages use to notice a new
  upload (section 10);
- the numbers on the pages are recounted, e.g. "Material Sphere (50)";
- the welcome page's list of files to fetch in the background is rewritten.

Problems come in two kinds:

- **errors** (a required field is missing, a value is out of range, an id is used twice, an id points
  at nothing, a JSON syntax error): nothing is written until they are fixed;
- **warnings** (probably a mistake, but the app still works, e.g. `mass_MeV` that does not match
  `mass_u`, or a discovery that nothing can ever unlock): the pages are updated, but read them.

A JSON mistake (a missing comma, a comma after the last entry, a missing quote) is reported with
the line and column and the lines around it.

Two more commands:

```bash
node build.js check
```

checks only and changes nothing. It ends with "everything is up to date" when the pages are ready
to upload (exit code 1 otherwise).

```bash
node build.js serve
```

builds, then serves the app at http://localhost:8080 and rebuilds whenever you save a file (section 3).

Do not edit the `?v=…` stamps, the `spacs-build` fingerprint, the numbers inside
`<span data-count="…">` or the `spacsPrefetch` list by hand: `build.js` writes them.

---

## 3. Trying it on your computer or phone

The mode pages load their data files with `fetch`, so the app has to come from a web server. If you
open `index.html` straight from disk, the welcome page works, but a mode page shows a message saying
that it needs a web server.

```bash
node build.js serve
```

Then open http://localhost:8080. Every time you save a file, the pages are rebuilt; reload the page
in the browser to see the change. A different port: `node build.js serve 3000`. If the port is busy,
the next free one is used.

To try it **on your phone** (same Wi-Fi as the computer):

```bash
node build.js serve --lan
```

It prints addresses like `http://192.168.1.23:8080`; open one on the phone. Your computer's firewall
may ask whether to allow Node.js.

Outside Telegram the app works like a website: the browser's Back button and the Home button lead to
the welcome page. The Telegram parts (its Back button, the ⋯ menu, haptics) only work inside Telegram.

---

## 4. Adding a material

Materials are in `data/materials.json`: a list `[ … ]` of entries `{ … }` separated by commas.

1. Copy an entry of the same kind (an atom, a molecule, a cluster, a grain) and paste it after the last
   entry of its category; mind the comma between entries.
2. Change the values (table below). The `id` must be new.
3. Run `node build.js` and fix whatever it reports.
4. Try it with `node build.js serve`, then upload (section 8).

The new material appears in Acceleration Mode's **Material Sphere** list, in Colliding Mode's lists for
**both projectiles**, and in every count on the pages. No code changes are needed.

Example, a nickel ion:

```json
  {
    "id": "ni58_ion",
    "name": "Nickel-58",
    "symbol": "⁵⁸Ni¹⁵⁺",
    "category": "Transition & Post-Transition Metals",
    "catCode": "C05",
    "structure": "atomic",
    "mass_u": 57.927113,
    "charge_e": 15,
    "max_charge_e": 28,
    "Z": 28,
    "A": 58,
    "n_atoms": 1,
    "bind_eV": 499,
    "radius_m": 1.35e-10,
    "tensile_Pa": null,
    "T_break": 490000,
    "emis": 0.04,
    "color": "#A3E635"
  }
```

### The fields

| Field | Meaning | Rule |
|---|---|---|
| `id` | Internal name, used to remember selections and in `experiments.json`. | New; lower-case letters, digits and `_`, starting with a letter. Not also a particle id. |
| `name` | Shown in the lists, e.g. `"Nickel-58"`. | Text without `<`, `>` or `"`. |
| `symbol` | Shown in the lists and readouts, e.g. `"⁵⁸Ni¹⁵⁺"` (Unicode super/subscripts). | Same as `name`. |
| `category` | The group it is listed under. | Exactly the same text as the other materials with its `catCode`. |
| `catCode` | Its category (below). It also decides how it collides in Colliding Mode. | `C03` … `C10`. |
| `structure` | `atomic` (one atom), `molecular`, `cluster`, `macromolecule` or `dust_grain`. | One of those. |
| `mass_u` | Mass of the ion in u (atomic mass units): the atom's mass (AME2020) minus the missing electrons, `charge_e` × 0.000548580 u. For ⁵⁸Ni¹⁵⁺: 57.935342 − 15 × 0.000548580 = 57.927113. | Above 0. |
| `charge_e` | Charge it starts with, in e. | A whole number, 1 or more. |
| `max_charge_e` | Highest charge it can be stripped to while it is accelerated. | A whole number, 1 or more; for an atom, at most `Z`. |
| `Z`, `A` | Atomic number and mass number of its nucleus. They are used for nuclear reactions (fusion, spallation). Molecules, clusters and grains use the values of a representative nucleus (C₆₀ has `Z` 6, `A` 12). | Whole numbers; `Z` 1 to 118. |
| `n_atoms` | Number of atoms in it (1 for an atom). | A whole number, 1 or more. |
| `bind_eV` | Energy in eV needed to remove its next electron. Whether electrons are stripped during acceleration depends on it. | Above 0. |
| `radius_m` | Radius in metres. It sets how fast it heats up and the stress on it in the bends. | Above 0. |
| `tensile_Pa` | Tensile strength in Pa, for things that can be torn apart (molecules, clusters, grains): it breaks when the centripetal stress or its temperature gets too high. Use `null` for a single atom. | `null` or above 0. |
| `T_break` | Temperature in K at which it breaks up (with `tensile_Pa`). It also sets the scale of the glow. | Above 0. |
| `emis` | Emissivity, how well it sheds heat as light. It sets the temperature it settles at. | Above 0, at most 1. |
| `color` | Colour of its dot and trail. | `"#RRGGBB"`. |
| `diss` | *Optional.* How it falls apart, e.g. `"C58+ + C2 dimer evaporation"`. Reference only; not shown in the app. | Text. |
| `rayleigh_e` | *Optional.* Rayleigh charge limit in e. Reference only; not shown in the app. | Above 0. |

The categories, and how each kind collides in Colliding Mode:

| `catCode` | `category` (the text in the lists) | Collides as |
|---|---|---|
| `C03` | `Noble Gases` | heavy ion |
| `C04` | `Light Non-Metals & Metalloids` | heavy ion |
| `C05` | `Transition & Post-Transition Metals` | heavy ion |
| `C06` | `Radioactive & Actinide Isotopes` | heavy ion |
| `C07` | `Simple Molecular Ions (Diatomic & Triatomic)` | composite object |
| `C08` | `Polyatomic & Heavy Atomic Ions` | composite object |
| `C09` | `Fullerenes & Nanoclusters` | composite object |
| `C10` | `Macromolecules & Mesoscopic Grains` | composite object |

`build.js` also warns about likely slips:
- an atom (`"structure": "atomic"`) with `n_atoms` other than 1;
- an atom with `max_charge_e` above `Z`;
- an atom whose `mass_u` is far from `A`;
- an atom whose name does not match its element (Z = 28 is Nickel);
- `n_atoms` 1 with a structure other than `atomic`.

A field it does not know, for example a misspelt name, is also reported, because the simulator would
ignore it.

A new **category** is a code change (the collision rules in `js/colliding/collision.js` and the list
of codes in `build.js`), so use the existing ones.

---

## 5. Adding a particle, an experiment, a discovery or a help text

### Particles — `data/particles.json`

Particles are listed in Acceleration Mode's **Particle Beam** list and in both of Colliding Mode's
projectile lists.

| Field | Meaning |
|---|---|
| `id`, `name`, `symbol`, `color` | As for materials. |
| `category`, `catCode` | `"Leptons"` / `C01` (collides as a lepton) or `"Light Hadrons & Atomic Nuclei"` / `C02` (as a hadron). |
| `mass_u`, `mass_MeV` | Mass in u and in MeV/c² (`build.js` warns if they disagree). `mass_kg` is optional. |
| `charge_e` | Charge in e: a whole number, not 0 (an uncharged particle cannot be steered round the ring). |
| `Z`, `A`, `n_atoms` | 0 for a lepton; for a nucleus its Z, A and 1. |
| `radius_m` | Radius in metres. |
| `is_hadron` | `true` or `false`. |
| `spin`, `norm_emit`, `dot_px` | *Optional:* spin; normalised beam emittance in m·rad; dot size in pixels. |

### Experiments — `data/experiments.json`

These are the preset buttons of Colliding Mode.

```json
  {
    "id": "rhic_qgp",
    "label": "🔥 Quark-Gluon Plasma (Au⁷⁹⁺ + Au⁷⁹⁺)",
    "tag": "100 GeV/u • QGP",
    "geometry": "HEAD_ON",
    "a": "au197_ion",
    "b": "au197_ion",
    "speed": { "delta": 4.336e-5 },
    "note": "100 GeV per nucleon (√s_NN = 200 GeV), RHIC's top gold–gold energy"
  }
```

- `geometry` is `HEAD_ON` (two beams) or `FIXED_TARGET` (`b` stands still).
- `a` and `b` are ids from `particles.json` or `materials.json`.
- `speed` is either `{ "beta": v/c }`, or, for speeds extremely close to light, `{ "delta": 1 − v/c }`
  (`{ "delta": 1e-13 }` means 1 − 10⁻¹³ c). For a real beam energy: γ = energy per nucleon ÷ mass per
  nucleon (about 0.931 GeV for nuclei, 0.938 GeV for a proton), then delta ≈ 1 / (2γ²). A 6.8 TeV proton
  has γ = 7247 and delta = 9.52e-9.
- `note` is an optional sentence, shown as the button's tooltip (and read out by screen readers).

### Discoveries — `data/discoveries.json`

These are the badges of the discovery tracker.

```json
  {
    "key": "lambda_zero",
    "matches": ["lambda_zero"],
    "label": "Λ⁰",
    "title": "Lambda Hyperon",
    "help": "lambda_zero",
    "helpLabel": "Lambda Hyperon"
  }
```

- **`matches`** lists what unlocks the badge. A collision has to create one of them: either an id from
  `created-particles.json`, or one of the elements the simulator reports when it makes them:
  `Au_79` (gold, by fusion or by spallation in Acceleration Mode), `Fl_114` or `Og_118`.
  Other elements need a change in `js/colliding/collision.js`.
- **`help`** is a key in `glossary.json`: the text shown when the badge is tapped.

`build.js` warns when nothing can ever unlock a badge.

### Help texts — `data/glossary.json`

The help texts are one object, `{ "key": { … }, … }`:

```json
  "lambda_zero": {
    "cat": "Neutral Particle",
    "color": "#34d399",
    "title": "Λ⁰ — Lambda Hyperon",
    "body": "A <strong>neutral strange baryon</strong> …"
  }
```

- `body` is text, or a list of lines `["…", "…"]`, and may contain simple HTML such as `<strong>`.
- `cat` and `color` (the card's label and colour) are optional.
- The "?" buttons on the pages name their text with `data-help="key"`.
- A created particle's text (shown when its track is tapped) uses the particle's id as its key.

`build.js` checks that every key used anywhere exists.

---

## 6. The other data files

These drive the physics of Colliding Mode and are best changed with the specification at hand.
`build.js` checks every reference between them.

| File | What it holds |
|---|---|
| `created-particles.json` | Every particle a collision can create: `mass` (MeV), charge `q`, baryon number `B` (optional, 0 if missing: 1 for p, n, Λ and Σ, −1 for p̄, the number of nucleons for nuclear pieces), lifetime `tau` (s, `null` = stable), the detector `layer` where it ends, its `decays` (`{ "br": branching ratio, "out": [ids] }`), `"rare": true` for the ones shown in gold. A particle that lives less than 10⁻¹² s decays at the collision point, and so do its own short-lived products (a Higgs → W⁺ e⁻ ν, then the W⁺ → hadrons); only the long-lived ones leave tracks. Each decay is picked as often as its `br` (they need not add up to exactly 1). |
| `collision-matrix.json` | For each pair family (`LEP_LEP`, `LEP_HAD_NUC`, `HAD_HAD`, `HAD_HEAVY_ION`, `HEAVY_HEAVY_ION`, `COMPOSITE_MESO`) and energy regime (`R1_ATOMIC_CHEM` … `R4_MULTI_TEV_FRONTIER`): the mechanism and the possible outcomes, each with a weight `w` and an optional minimum energy `min` (MeV). `min` is compared with the kinetic energy one colliding pair brings into the centre of mass; nuclei, molecules and grains count per nucleon, because new particles are made in single nucleon–nucleon collisions (gold on gold at RHIC makes a plasma, not Higgs bosons). If no outcome of the regime is allowed, the collision uses the regime below. An outcome may name its own `mech` (shown in the event log as the process, e.g. "Quark Pair → Hadrons"); otherwise the regime's is used. The extra "shower" particles of a collision are only added while that energy can pay for their mass. Charge and baryon number are conserved: what an outcome does not make stays in the **beam remnants**, which fly on down the beam pipe (not drawn, listed in the event log), and an outcome is only allowed if such remnants can exist and everything fits in √s. Energy and momentum are shared exactly, so the tracks and the remnants add up to √s. |
| `emissions.json` | The secondary radiation of Acceleration Mode (synchrotron light, bremsstrahlung, …) and its badges. |
| `labels.json` | Readable names for code words like `HEAVY_HEAVY_ION` or `DISPLACED_V0_TRACKER`; a missing one is shown with spaces for underscores (`build.js` warns). |
| `elements.json` | Symbol and name for Z = 1 … 122 (used for fusion products; 119–122 have the temporary IUPAC names Ununennium, Unbinilium, Unbiunium and Unbibium). |

---

## 7. Editing the pages, styles and scripts

- **Texts and layout:** edit the HTML pages. The parts marked
  `<!-- BEGIN SHARED: name -->` … `<!-- END SHARED: name -->` (top bar, settings popup, …) appear in
  more than one page and must stay identical. Change them in every page; `build.js` reports any
  difference.
- **Styles:** `css/base.css` is used by all pages, `welcome.css` by the welcome page and
  `simulator.css` by both mode pages.
- **Scripts:** see the folder list in section 1. A new script needs a `<script src="…" defer>` line
  in the right place in the page's `<head>`; scripts that are not used by any page are reported.

Run `node build.js` afterwards in every case.

---

## 8. Publishing on GitHub Pages

1. Run `node build.js` (or `node build.js check`: it must end with "everything is up to date").
2. Upload the folder's contents to the repository, keeping the folders: `index.html`,
   `acceleration.html`, `colliding.html`, `css/`, `js/`, `data/`, `icons/`. `build.js` and
   `README.md` may go too; the app does not use them.
3. If Pages is not on yet: repository **Settings → Pages → Deploy from a branch**, branch `main`,
   folder `/ (root)`.

The app is then at `https://<user>.github.io/<repository>/`. This address opens `index.html`.

*Optional:* an empty file named `.nojekyll` next to `index.html` makes GitHub skip its Jekyll step,
so uploads go live a little sooner. It is not needed, because no file name starts with `_`.

After an upload there is no need to change any link: pages that are already open, even in Telegram,
notice the new version (section 10). Because of the `?v=` stamps, phones download only the files that
changed: adding a material means `materials.json` and the three pages, not the whole app.

---

## 9. Telegram: the Mini App link and start links

**Mini App link.** In @BotFather the Mini App's address should be the folder's address,
`https://<user>.github.io/<repository>/` (or the same with `index.html` at the end). Use `/myapps` and
choose your app to change it. If the bot has a menu button that opens the app, change its address too
(`/mybots` → your bot → Bot Settings → Menu Button). BotFather's wording may differ slightly.

If the current address ends with the old file's name (for example `…/2D_SPACS_v0.36beta.html`) and you
would rather not change it, keep a file with that name next to `index.html` that forwards to the new
pages. Telegram's launch data (after `#`) is kept:

```html
<!DOCTYPE html>
<meta charset="UTF-8">
<title>2D SPACS</title>
<script>location.replace("./" + location.search + location.hash);</script>
```

**Start links** open a mode directly. The welcome page is still behind it for Back and Home:

| Where | Link |
|---|---|
| Telegram (direct link to the Mini App) | `https://t.me/<bot>/<app>?startapp=colliding` or `…?startapp=acceleration` |
| Browser | `https://<user>.github.io/<repository>/?screen=colliding` or `…?screen=acceleration` |

`accel`, `collide` and `collider` work too. Other parameters, such as `?quality=low`, are kept.

---

## 10. How the app behaves

**Moving between pages**
- **Back** (browser, Android, or Telegram's Back button) first closes an open popup, then returns to
  the welcome page. Inside Telegram, Telegram's own Back button is used, and the page changes do not
  add entries to the history.
- **Switching modes.** Selections carry over between the modes and are restored when you come back,
  for the whole visit (the browser tab or the Telegram session): particle and material, goal speed and
  ramp, Colliding Mode's projectiles and geometry. Discoveries and the graphics setting carry over too.
- **The tab of the mode already open** restarts that mode from rest.
- Choosing a mode from the welcome page starts a new run.

**Updates.** The pages check for a new upload when they start, and whenever the app comes back to the
screen (at most once a minute). A page nobody has touched yet reloads at once. Otherwise a small bar
offers **Reload**, so a run is never lost.

**Page changes** come in two steps. The page you leave animates first: the chosen card stays lit
while the rest fades, the mode tab lights up while the content fades, or the simulator fades out for
Home. Then the next page opens. The new page takes a moment to build (a fraction of a second on a
phone), and the screen holds still on that last picture meanwhile. Then the new page comes in. The browser animates this
(cross-document view transitions); browsers without them get the same steps, with the new page
animating itself. With "Reduce motion" switched on in the phone's settings, pages change at once. The
timings are `LEAVE_MS` in `js/shared/navigation.js` and the "PAGE CHANGES" part of `css/base.css`.

---

## 11. Data sources

The numbers were checked in December 2026 against the current editions, and corrected where they differed:

- **Beam particles** (`particles.json`: electron, proton, deuteron, …): CODATA 2022 (NIST).
- **Ions** (`materials.json`): AME2020 atomic masses minus the missing electrons (`charge_e` × 0.000548580 u).
  Electron binding energies (below 10⁻⁵ u) are left out. Tc-99m includes its 142.68 keV isomer energy.
- **Created particles** (`created-particles.json`: W, Z, Higgs, top, τ, kaons, Λ, …): masses, lifetimes
  and branching ratios from the PDG 2026 Review of Particle Physics.
- **Reaction thresholds** (`collision-matrix.json`): W pair 160.7 GeV, Z + Higgs 216.3 GeV, top pair 345.2 GeV.
- **Experiment presets** (`experiments.json`): the real beam energies: LHC 6.8 TeV per beam (2022–2026),
  LEP 104.5 GeV per beam (2000), RHIC 100 GeV per nucleon, and Dubna's ⁴⁸Ca beam at about 5.2 MeV/u.
- **Help texts** (`glossary.json`): discovery history (Fl, Og, gold), the CMS detector, and the ICRP 103
  dose limits in the dosimeter text.

Some parts stay simplified game models:

- the four-stage spallation cascade of Acceleration Mode;
- the fusion window, 3.5–9.5 MeV/u for every pair (real Coulomb barriers depend on the pair; superheavy
  experiments use about 4.8–5.7 MeV/u, because a hotter nucleus splits apart);
- the weights `w` of the outcomes, which are chosen for the game, not measured cross sections;
- how many shower particles a collision makes and how the energy is shared among them (energy, momentum,
  charge and baryon number add up exactly, but the energy spectra are not measured ones);
- the top speeds: 1 − 10⁻¹³ c cannot be reached in a real 4 km ring (electrons would lose about 54 TeV
  per turn to synchrotron light, and protons would need 2,500-tesla magnets).
