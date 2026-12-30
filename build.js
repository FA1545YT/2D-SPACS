#!/usr/bin/env node
// =============================================================================
// 2D SPACS — build.js: check the data, stamp the versions, serve for testing
// =============================================================================
// Needs Node.js 18 or newer and nothing else (no "npm install").
//
//   node build.js               check everything, then update the pages. Run it after every change.
//   node build.js check         only check; changes nothing. Ends with exit code 1 if something is
//                               wrong or the pages are not up to date (handy before an upload).
//   node build.js serve [port]  build, then serve the app at http://localhost:8080 and rebuild
//                               whenever a file changes. Add --lan to open it from a phone on the
//                               same Wi-Fi.
//
// "Update the pages" means (only index.html, acceleration.html and colliding.html are written):
//   - every link to one of the app's files gets ?v=<fingerprint of that file>, so after an upload
//     browsers and Telegram fetch exactly the files that changed and keep using the rest;
//   - <meta name="spacs-build"> gets a fingerprint of the whole app; the pages compare it with the
//     server's copy to notice a new upload (js/shared/update-check.js);
//   - the numbers shown on the pages (<span data-count="materials">50</span>) are recounted;
//   - the welcome page's list of files to fetch in the background is rewritten.
// Before anything is written, the data files are checked (required fields, value ranges, ids that
// point at other entries, …) and the parts marked <!-- BEGIN SHARED: name --> are compared across the
// pages. If something is wrong, nothing is written and the problems are listed.
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const http = require("http");
const os = require("os");

const ROOT = __dirname;
const WELCOME_PAGE = "index.html";
const MODE_PAGES = ["acceleration.html", "colliding.html"];
const PAGES = [WELCOME_PAGE, ...MODE_PAGES];
const ASSET_DIRS = ["css", "js", "data", "icons"]; // with the pages, everything that goes online
const DATA_FILES = ["particles", "materials", "emissions", "created-particles", "elements",
  "collision-matrix", "labels", "experiments", "discoveries", "glossary"];
const STAMP_LENGTH = 10;    // ?v=<10 hex digits>
const BUILD_ID_LENGTH = 12; // <meta name="spacs-build" content="<12 hex digits>">

// ---- What the code expects of the data --------------------------------------------------------------
// Pair families and energy regimes that Colliding mode looks up in data/collision-matrix.json
// (classifyPairFamily and classifyEnergyRegime in js/colliding/collision.js)
const PAIR_FAMILIES = ["LEP_LEP", "LEP_HAD_NUC", "HAD_HAD", "HAD_HEAVY_ION", "HEAVY_HEAVY_ION", "COMPOSITE_MESO"];
const ENERGY_REGIMES = ["R1_ATOMIC_CHEM", "R2_NUCLEAR_RES", "R3_EW_DIS_QGP_ONSET", "R4_MULTI_TEV_FRONTIER"];
// catCode decides how a projectile collides (classifyPairFamily): C01 lepton, C02 light hadron or
// nucleus, C03–C06 heavy ion, C07–C10 composite (molecules, clusters, grains)
const PARTICLE_CAT_CODES = ["C01", "C02"];
const MATERIAL_CAT_CODES = ["C03", "C04", "C05", "C06", "C07", "C08", "C09", "C10"];
const MATERIAL_STRUCTURES = ["atomic", "molecular", "cluster", "macromolecule", "dust_grain"];
// Where a created particle ends in the detector (buildDetectorTrack in js/colliding/collision.js)
const DETECTOR_LAYERS = ["ECAL", "TRACKER_ECAL", "MUON_CHAMBERS", "VERTEX_DECAY_TRACKER", "ESCAPES_MISSING_ET",
  "TRACKER_HCAL", "VERTEX_DECAY_TO_ECAL", "DISPLACED_V0_TRACKER", "HCAL", "TRACKER_HCAL_ANNIHILATION",
  "DISPLACED_KINK_TRACKER", "VERTEX_DECAY", "VERTEX_PROMPT_DECAY", "VERTEX_FIREBALL_EXPANSION",
  "BEAMPIPE_OR_INNER_TRACKER", "BEAMPIPE_INNER_PIXEL", "BEAMPIPE_THERMAL_CLOUD"];
// Created particles the code uses by name: the shower after every collision, superheavy fusion and
// fallbacks (js/colliding/collision.js). Names written as CREATED_PARTICLES.name are found automatically.
const CODE_CREATED_IDS = ["gamma", "e_minus", "e_plus", "mu_minus", "mu_plus", "pi_plus", "pi_minus", "pi_zero",
  "K_plus", "K_minus", "proton", "antiproton", "neutron", "fused_compound_nucleus"];
const U_TO_MEV = 931.49410242;     // 1 u in MeV/c²
const U_TO_KG = 1.66053906660e-27; // 1 u in kg

const SPECIES_ID = /^[a-z][a-z0-9_]*$/;
const CODE_ID = /^[A-Za-z][A-Za-z0-9_]*$/;

// ---- Small helpers ------------------------------------------------------------------------------------
const abs = file => path.join(ROOT, ...file.split("/"));
const readRaw = file => fs.readFileSync(abs(file), "utf8");
const readText = file => readRaw(file).replace(/^﻿/, ""); // without a byte-order mark (Notepad)
const isFile = file => { try { return fs.statSync(abs(file)).isFile(); } catch (err) { return false; } };
const fingerprint = (data, length) => crypto.createHash("sha256").update(data).digest("hex").slice(0, length);
const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
const isNumber = v => typeof v === "number" && Number.isFinite(v);
const kb = bytes => `${(bytes / 1024).toFixed(1)} KB`;
const show = v => {
  const s = JSON.stringify(v);
  if (s === undefined) return String(v);
  return s.length > 70 ? `${s.slice(0, 67)}…` : s;
};
const clip = text => (text.length > 100 ? `${text.slice(0, 97)}…` : text);
const relativeOff = (a, b) => Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-300);

// Every file under a folder (its sub-folders too), sorted, hidden files left out
function listFiles(dir) {
  const out = [];
  const walk = d => {
    let entries = [];
    try {
      entries = fs.readdirSync(abs(d), { withFileTypes: true });
    } catch (err) {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const file = `${d}/${entry.name}`;
      if (entry.isDirectory()) walk(file);
      else if (entry.isFile()) out.push(file);
    }
  };
  walk(dir);
  return out.sort();
}

function listDirs(dir) {
  const out = [dir];
  for (const entry of fs.readdirSync(abs(dir), { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith(".")) out.push(...listDirs(`${dir}/${entry.name}`));
  }
  return out;
}

class Problems {
  constructor() {
    this.errors = [];
    this.warnings = [];
  }
  error(where, text) { this.errors.push(`${where}: ${text}`); }
  warn(where, text) { this.warnings.push(`${where}: ${text}`); }
}

// ---- Reading the data files ----------------------------------------------------------------------------
function loadJSON(file, problems) {
  if (!isFile(file)) {
    problems.error(file, "file not found");
    return undefined;
  }
  const text = readText(file);
  try {
    return JSON.parse(text);
  } catch (err) {
    const at = /position (\d+)/.exec(err.message);
    const reason = err.message.replace(/ in JSON at position.*$/s, "").replace(/^Unexpected token/, "unexpected");
    if (!at) {
      problems.error(file, `not valid JSON (${reason})`);
      return undefined;
    }
    const pos = Number(at[1]);
    const lines = text.split("\n");
    const lineNo = text.slice(0, pos).split("\n").length;
    const column = pos - text.lastIndexOf("\n", pos - 1);
    // the line before too: a missing comma belongs at the end of it
    const context = [lineNo - 1, lineNo].filter(n => n >= 1 && n <= lines.length)
      .map(n => `    ${String(n).padStart(5)} | ${clip(lines[n - 1].replace(/\s+$/, ""))}`).join("\n");
    problems.error(file, `not valid JSON at line ${lineNo}, column ${column}: ${reason}\n${context}\n` +
      "    (usual causes: a missing comma between two entries or fields, a comma after the last one, a missing quote)");
    return undefined;
  }
}

// ---- Field rules ----------------------------------------------------------------------------------------
// text: shown on the page, often through HTML, so it must not contain < > or " (js/sim/data.js would replace them)
const R = {
  text: { kind: "text" },
  string: { kind: "string" },
  color: { kind: "color" },
  bool: { kind: "boolean" },
  num: limits => ({ kind: "number", ...limits }),
  int: limits => ({ kind: "number", integer: true, ...limits }),
  match: (pattern, what) => ({ kind: "match", pattern, what }),
  oneOf: values => ({ kind: "oneOf", values }),
  list: (item, nonEmpty, what) => ({ kind: "list", item, nonEmpty, what }),
  any: what => ({ kind: "any", what }), // checked by hand
  optional: rule => ({ ...rule, optional: true }),
  nullable: rule => ({ ...rule, nullable: true })
};
const SPECIES_ID_RULE = R.match(SPECIES_ID, "an id: lower-case letters, digits and _, starting with a letter");
const CODE_ID_RULE = R.match(CODE_ID, "an id: letters, digits and _, starting with a letter");

function describe(rule) {
  let text;
  switch (rule.kind) {
    case "text": text = "text without < > or \""; break;
    case "string": text = "text"; break;
    case "color": text = "a colour written like \"#38BDF8\""; break;
    case "boolean": text = "true or false"; break;
    case "match": text = rule.what; break;
    case "oneOf": text = `one of ${rule.values.map(v => JSON.stringify(v)).join(", ")}`; break;
    case "list": text = rule.what || `a list [ … ]${rule.nonEmpty ? " with at least one item" : ""} of ${describe(rule.item)}`; break;
    case "any": text = rule.what || "a value"; break;
    case "number": {
      const limits = [];
      if (rule.above !== undefined) limits.push(`above ${rule.above}`);
      if (rule.min !== undefined) limits.push(`at least ${rule.min}`);
      if (rule.below !== undefined) limits.push(`below ${rule.below}`);
      if (rule.max !== undefined) limits.push(`at most ${rule.max}`);
      if (rule.notZero) limits.push("other than 0");
      text = `${rule.integer ? "a whole number" : "a number"}${limits.length ? ` ${limits.join(" and ")}` : ""}`;
      break;
    }
    default: text = "?";
  }
  return rule.nullable ? `${text}, or null` : text;
}

function valueOk(v, rule) {
  if (rule.kind === "any") return v !== undefined;
  if (v === null) return Boolean(rule.nullable);
  switch (rule.kind) {
    case "text": return typeof v === "string" && v.trim() !== "" && !/[<>"]/.test(v);
    case "string": return typeof v === "string" && v.trim() !== "";
    case "color": return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
    case "boolean": return typeof v === "boolean";
    case "match": return typeof v === "string" && rule.pattern.test(v);
    case "oneOf": return rule.values.includes(v);
    case "list": return Array.isArray(v) && (!rule.nonEmpty || v.length > 0) && v.every(item => valueOk(item, rule.item));
    case "number":
      return isNumber(v) &&
        (!rule.integer || Number.isInteger(v)) &&
        (rule.above === undefined || v > rule.above) &&
        (rule.min === undefined || v >= rule.min) &&
        (rule.below === undefined || v < rule.below) &&
        (rule.max === undefined || v <= rule.max) &&
        (!rule.notZero || v !== 0);
    default: return false;
  }
}

// Checks one entry against its rules; false if it is not an object at all
function checkEntry(entry, rules, where, problems) {
  if (!isObject(entry)) {
    problems.error(where, `must be an object { … } (found ${show(entry)})`);
    return false;
  }
  for (const [field, rule] of Object.entries(rules)) {
    if (!(field in entry)) {
      if (!rule.optional) problems.error(where, `"${field}" is missing; it must be ${describe(rule)}`);
      continue;
    }
    const v = entry[field];
    if (valueOk(v, rule)) continue;
    if (rule.kind === "text" && typeof v === "string" && /[<>"]/.test(v)) {
      problems.error(where, `"${field}" must not contain < > or " (the text is placed into the page's HTML); found ${show(v)}`);
    } else {
      problems.error(where, `"${field}" must be ${describe(rule)}; found ${show(v)}`);
    }
  }
  for (const field of Object.keys(entry)) {
    if (!(field in rules)) problems.warn(where, `unknown field "${field}": the simulator does not use it (misspelt?)`);
  }
  return true;
}

function entryName(file, entry, index, idField) {
  return isObject(entry) && typeof entry[idField] === "string" ? `${file} › "${entry[idField]}"` : `${file} › entry ${index + 1}`;
}

// A list of entries with unique ids; returns the entries that are objects
function checkList(file, list, rules, idField, problems) {
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    problems.error(file, "must be a list [ … ] of entries");
    return [];
  }
  const seen = new Set();
  const entries = [];
  list.forEach((entry, i) => {
    const where = entryName(file, entry, i, idField);
    if (!checkEntry(entry, rules, where, problems)) return;
    const id = entry[idField];
    if (typeof id === "string") {
      if (seen.has(id)) problems.error(where, `the ${idField} "${id}" is used twice in this file`);
      seen.add(id);
    }
    entries.push(entry);
  });
  return entries;
}

// A { key: entry } map; returns [key, entry] pairs whose entry is an object
function checkMap(file, map, keyRule, problems) {
  if (map === undefined) return [];
  if (!isObject(map)) {
    problems.error(file, "must be an object { … }");
    return [];
  }
  const out = [];
  for (const [key, entry] of Object.entries(map)) {
    if (keyRule && !valueOk(key, keyRule)) problems.error(`${file} › "${key}"`, `the key must be ${describe(keyRule)}`);
    out.push([key, entry]);
  }
  return out;
}

// ---- The rules for each data file ---------------------------------------------------------------------
const PARTICLE_RULES = {
  id: SPECIES_ID_RULE,
  name: R.text,
  symbol: R.text,
  category: R.text,
  catCode: R.oneOf(PARTICLE_CAT_CODES),
  mass_u: R.num({ above: 0 }),
  mass_kg: R.optional(R.num({ above: 0 })),
  mass_MeV: R.num({ above: 0 }),
  charge_e: R.int({ notZero: true }),
  Z: R.int({ min: 0 }),
  A: R.int({ min: 0 }),
  n_atoms: R.int({ min: 0 }),
  spin: R.optional(R.num({ min: 0 })),
  radius_m: R.num({ above: 0 }),
  is_hadron: R.bool,
  norm_emit: R.optional(R.num({ above: 0 })),
  color: R.color,
  dot_px: R.optional(R.num({ above: 0 }))
};

const MATERIAL_RULES = {
  id: SPECIES_ID_RULE,
  name: R.text,
  symbol: R.text,
  category: R.text,
  catCode: R.oneOf(MATERIAL_CAT_CODES),
  structure: R.oneOf(MATERIAL_STRUCTURES),
  mass_u: R.num({ above: 0 }),
  charge_e: R.int({ min: 1 }),
  max_charge_e: R.int({ min: 1 }),
  Z: R.int({ min: 1, max: 118 }),
  A: R.int({ min: 1 }),
  n_atoms: R.int({ min: 1 }),
  bind_eV: R.num({ above: 0 }),
  radius_m: R.num({ above: 0 }),
  tensile_Pa: R.nullable(R.num({ above: 0 })),
  T_break: R.num({ above: 0 }),
  emis: R.num({ above: 0, max: 1 }),
  diss: R.optional(R.string),
  rayleigh_e: R.optional(R.num({ above: 0 })),
  color: R.color
};

const emissionRules = badgeIds => ({
  id: CODE_ID_RULE,
  name: R.text,
  symbol: R.text,
  category: R.text,
  mass_MeV: R.nullable(R.num({ min: 0 })), // null: the mass varies (fragments)
  q: R.int({}),
  tau_s: R.optional(R.nullable(R.num({ above: 0 }))),
  beta_th: R.num({ above: 0, below: 1 }),
  gamma_th: R.optional(R.num({ min: 1 })),
  eps_c_th: R.optional(R.num({ above: 0 })),
  hadron_only: R.optional(R.bool),
  mat_only: R.optional(R.bool),
  color: R.color,
  badge: R.optional(badgeIds.length ? R.oneOf(badgeIds) : R.string)
});

const CREATED_RULES = {
  id: CODE_ID_RULE,
  name: R.text,
  symbol: R.text,
  cat: R.match(/^[a-z][a-z0-9_]*$/, "a lower-case word like \"meson\""),
  mass: R.num({ min: 0 }),
  q: R.num({}),
  tau: R.nullable(R.num({ above: 0 })),
  th: R.num({ min: 0 }),
  layer: R.oneOf(DETECTOR_LAYERS),
  decays: R.list(R.any(), false, "a list [ … ] of decays (use [] for a particle that does not decay)"),
  B: R.optional(R.int({})),
  rare: R.optional(R.bool)
};
const DECAY_RULES = { br: R.num({ above: 0, max: 1 }), out: R.list(R.string, true), label: R.optional(R.text) };
const REGIME_RULES = { mech: CODE_ID_RULE, T_model: CODE_ID_RULE, channels: R.list(R.any(), true, "a list [ … ] with at least one channel") };
const CHANNEL_RULES = { out: R.list(R.string, true), w: R.num({ above: 0 }), min: R.optional(R.num({ above: 0 })), mech: R.optional(CODE_ID_RULE) };

const EXPERIMENT_RULES = {
  id: CODE_ID_RULE,
  label: R.text,
  tag: R.text,
  geometry: R.oneOf(["HEAD_ON", "FIXED_TARGET"]),
  a: R.string,
  b: R.string,
  speed: R.any("{ \"beta\": v/c } or { \"delta\": 1 − v/c }"),
  note: R.optional(R.text)
};

const DISCOVERY_RULES = {
  key: CODE_ID_RULE,
  matches: R.list(R.string, true),
  label: R.text,
  title: R.text,
  help: R.string,
  helpLabel: R.text,
  hint: R.text // how to find it in the app, shown under the badge's help text
};

const GLOSSARY_RULES = {
  title: R.string,
  body: R.any("text, or a list of lines [ \"…\", \"…\" ]"),
  cat: R.optional(R.string),
  color: R.optional(R.color)
};

// ---- Checking the data ------------------------------------------------------------------------------------
function checkData(problems, code, pages) {
  const raw = {};
  for (const name of DATA_FILES) raw[name] = loadJSON(`data/${name}.json`, problems);

  // elements.json: { "1": { "symbol": "H", "name": "Hydrogen" }, … }, up to Z = 122: fusion makes elements up to
  // Z₁ + Z₂ = 122 (js/colliding/collision.js), and 119–122 have temporary IUPAC names (Ununennium …)
  const MAX_ELEMENT_Z = 122;
  const elements = new Map();
  for (const [key, el] of checkMap("data/elements.json", raw.elements, R.match(/^[1-9][0-9]*$/, "an atomic number like \"26\""), problems)) {
    const where = `data/elements.json › "${key}"`;
    if (Number(key) > MAX_ELEMENT_Z) problems.error(where, `atomic numbers go up to ${MAX_ELEMENT_Z}`);
    if (checkEntry(el, { symbol: R.match(/^[A-Z][a-z]{0,2}$/, "an element symbol like \"Fe\""), name: R.text }, where, problems)) {
      elements.set(Number(key), el);
    }
  }
  if (raw.elements !== undefined) {
    const missing = [];
    for (let z = 1; z <= MAX_ELEMENT_Z; z++) if (!elements.has(z)) missing.push(z);
    if (missing.length) problems.warn("data/elements.json", `no entry for Z = ${missing.join(", ")} (shown as "Element <Z>")`);
  }

  // particles.json and materials.json: one list of species (the menus and lookups use both)
  const particles = checkList("data/particles.json", raw.particles, PARTICLE_RULES, "id", problems);
  const materials = checkList("data/materials.json", raw.materials, MATERIAL_RULES, "id", problems);
  const species = new Map(particles.map(p => [p.id, p]));
  for (const m of materials) {
    if (particles.some(p => p.id === m.id)) problems.error(`data/materials.json › "${m.id}"`, `the id "${m.id}" is also used in data/particles.json`);
    else if (!species.has(m.id)) species.set(m.id, m);
  }
  const categoryCode = new Map(); // category → { code, id }
  const codeCategories = new Map(); // catCode → { category: [where, …] }
  for (const [file, list] of [["data/particles.json", particles], ["data/materials.json", materials]]) {
    for (const s of list) {
      if (typeof s.category !== "string" || typeof s.catCode !== "string") continue;
      const where = `${file} › "${s.id}"`;
      const first = categoryCode.get(s.category);
      if (!first) categoryCode.set(s.category, { code: s.catCode, id: s.id });
      else if (first.code !== s.catCode) {
        problems.error(where, `category "${s.category}" has catCode ${first.code} at "${first.id}" but ${s.catCode} here (one category, one code)`);
        continue;
      }
      if (!codeCategories.has(s.catCode)) codeCategories.set(s.catCode, new Map());
      const categories = codeCategories.get(s.catCode);
      categories.set(s.category, [...(categories.get(s.category) || []), where]);
    }
  }
  // A misspelt category would be a group of its own in the lists: the text that most entries of a code have is right
  for (const [code, categories] of codeCategories) {
    const [[right], ...others] = [...categories].sort((a, b) => b[1].length - a[1].length);
    for (const [category, places] of others) {
      for (const where of places) problems.error(where, `category "${category}": the other entries with catCode ${code} have "${right}" (one code, one category; misspelt?)`);
    }
  }
  for (const p of particles) {
    const where = `data/particles.json › "${p.id}"`;
    if (isNumber(p.mass_u) && isNumber(p.mass_MeV) && relativeOff(p.mass_MeV, p.mass_u * U_TO_MEV) > 1e-3) {
      problems.warn(where, `mass_MeV (${p.mass_MeV}) does not match mass_u (${p.mass_u} u = ${(p.mass_u * U_TO_MEV).toPrecision(8)} MeV)`);
    }
    if (isNumber(p.mass_u) && isNumber(p.mass_kg) && relativeOff(p.mass_kg, p.mass_u * U_TO_KG) > 1e-3) {
      problems.warn(where, `mass_kg (${p.mass_kg}) does not match mass_u (${p.mass_u} u = ${(p.mass_u * U_TO_KG).toPrecision(8)} kg)`);
    }
  }
  for (const m of materials) {
    const where = `data/materials.json › "${m.id}"`;
    if (Number.isInteger(m.charge_e) && Number.isInteger(m.max_charge_e) && m.max_charge_e < m.charge_e) {
      problems.error(where, `max_charge_e (${m.max_charge_e}) must be at least charge_e (${m.charge_e})`);
    }
    if (m.structure === "atomic") {
      if (m.n_atoms !== 1) problems.warn(where, `an "atomic" material should have n_atoms 1 (found ${show(m.n_atoms)})`);
      if (Number.isInteger(m.Z) && Number.isInteger(m.max_charge_e) && m.max_charge_e > m.Z) {
        problems.warn(where, `max_charge_e (${m.max_charge_e}) is above Z (${m.Z}): an atom has only Z electrons to lose`);
      }
      if (isNumber(m.mass_u) && Number.isInteger(m.A) && relativeOff(m.mass_u, m.A) > 0.02) {
        problems.warn(where, `mass_u (${m.mass_u}) is far from A (${m.A}); for one atom they should be close`);
      }
      const el = elements.get(m.Z);
      if (el && typeof m.name === "string" && !m.name.toLowerCase().includes(el.name.toLowerCase())) {
        problems.warn(where, `Z = ${m.Z} is ${el.name}, but the name is "${m.name}"`);
      }
    } else if (m.n_atoms === 1) {
      problems.warn(where, `n_atoms is 1 but structure is "${m.structure}" (use "atomic" for a single atom)`);
    }
  }
  const reported = new Set();
  for (const { field, id } of code.defaults) {
    const files = field === "particleId" ? ["particles"] : field === "materialId" ? ["materials"] : ["particles", "materials"];
    if (files.some(name => raw[name] === undefined) || reported.has(id)) continue; // unreadable file: reported above
    const ok = field === "particleId" ? particles.some(p => p.id === id) : field === "materialId" ? materials.some(m => m.id === id) : species.has(id);
    if (!ok) {
      reported.add(id);
      problems.error(files.map(name => `data/${name}.json`).join(" or "), `"${id}" is missing: the simulator starts with it (${field} in the code)`);
    }
  }

  // emissions.json
  const badgeIds = [...new Set(MODE_PAGES.flatMap(p => [...(pages[p] || "").matchAll(/id="(bdg[A-Za-z0-9]+)"/g)].map(m => m[1])))];
  const emissions = checkList("data/emissions.json", raw.emissions, emissionRules(badgeIds), "id", problems);
  for (const e of emissions) {
    if (e.hadron_only && e.mat_only) problems.warn(`data/emissions.json › "${e.id}"`, "has both hadron_only and mat_only");
  }

  // created-particles.json: { "gamma": { "id": "gamma", … }, … }
  const created = new Map();
  for (const [key, c] of checkMap("data/created-particles.json", raw["created-particles"], CODE_ID_RULE, problems)) {
    const where = `data/created-particles.json › "${key}"`;
    if (!checkEntry(c, CREATED_RULES, where, problems)) continue;
    if (c.id !== key) problems.error(where, `"id" must be the same as the key "${key}"; found ${show(c.id)}`);
    created.set(key, c);
  }
  for (const [key, c] of created) {
    if (!Array.isArray(c.decays)) continue;
    c.decays.forEach((decay, i) => {
      const where = `data/created-particles.json › "${key}" › decay ${i + 1}`;
      if (!checkEntry(decay, DECAY_RULES, where, problems) || !Array.isArray(decay.out)) return;
      for (const out of decay.out) {
        if (typeof out === "string" && !created.has(out)) problems.error(where, `"${out}" is not in data/created-particles.json`);
      }
      if (!decay.out.every(out => created.has(out))) return;
      // (not the charge of a quark: the particles of its jet cannot add up to 2/3 e)
      const sum = field => decay.out.reduce((total, out) => total + (created.get(out)[field] || 0), 0);
      if (Number.isInteger(c.q) && sum("q") !== c.q) problems.warn(where, `the charge changes from ${c.q} to ${sum("q")}`);
      if (sum("B") !== (c.B || 0)) problems.warn(where, `the baryon number changes from ${c.B || 0} to ${sum("B")}`);
      if (sum("mass") > c.mass) problems.warn(where, `not enough energy: ${sum("mass")} MeV of particles from ${c.mass} MeV`);
    });
  }
  if (raw["created-particles"] !== undefined) {
    for (const id of new Set([...CODE_CREATED_IDS, ...code.createdByName])) {
      if (!created.has(id)) problems.error("data/created-particles.json", `"${id}" is missing: the simulator uses it by name (js/colliding/collision.js)`);
    }
  }

  // labels.json: { "CODE": "Shown text", … }
  const labels = new Map();
  for (const [key, text] of checkMap("data/labels.json", raw.labels, null, problems)) {
    if (valueOk(text, R.text)) labels.set(key, text);
    else problems.error(`data/labels.json › "${key}"`, `must be ${describe(R.text)}; found ${show(text)}`);
  }
  const labelMissing = new Set();
  const needsLabel = (codeText, where) => {
    if (raw.labels === undefined || typeof codeText !== "string" || labels.has(codeText) || labelMissing.has(codeText)) return;
    labelMissing.add(codeText);
    problems.warn(where, `"${codeText}" has no entry in data/labels.json, so it is shown as "${codeText.replace(/_/g, " ")}"`);
  };
  for (const [key, c] of created) needsLabel(c.layer, `data/created-particles.json › "${key}"`);

  // collision-matrix.json: family → regime → { mech, T_model, channels: [{ out, w, min?, mech? }] }
  const producible = new Set(); // what collisions can report (for the discoveries)
  const matrix = raw["collision-matrix"];
  if (matrix !== undefined && !isObject(matrix)) problems.error("data/collision-matrix.json", "must be an object { … }");
  else if (matrix !== undefined) {
    for (const family of Object.keys(matrix)) {
      if (!PAIR_FAMILIES.includes(family)) problems.warn(`data/collision-matrix.json › ${family}`, `not a pair family the simulator uses (${PAIR_FAMILIES.join(", ")})`);
    }
    for (const family of PAIR_FAMILIES) {
      const regimes = matrix[family];
      if (!isObject(regimes)) {
        problems.error(`data/collision-matrix.json › ${family}`, "missing: every pair family needs all four energy regimes");
        continue;
      }
      needsLabel(family, `data/collision-matrix.json › ${family}`);
      for (const regime of Object.keys(regimes)) {
        if (!ENERGY_REGIMES.includes(regime)) problems.warn(`data/collision-matrix.json › ${family} › ${regime}`, `not an energy regime the simulator uses (${ENERGY_REGIMES.join(", ")})`);
      }
      for (const regime of ENERGY_REGIMES) {
        const where = `data/collision-matrix.json › ${family} › ${regime}`;
        const entry = regimes[regime];
        if (entry === undefined) {
          problems.error(where, "missing (a collision in this regime would stop the simulator)");
          continue;
        }
        needsLabel(regime, where);
        if (!checkEntry(entry, REGIME_RULES, where, problems)) continue;
        needsLabel(entry.mech, where);
        if (!Array.isArray(entry.channels)) continue;
        entry.channels.forEach((channel, i) => {
          const chWhere = `${where} › channel ${i + 1}`;
          if (!checkEntry(channel, CHANNEL_RULES, chWhere, problems) || !Array.isArray(channel.out)) return;
          if (channel.mech !== undefined) needsLabel(channel.mech, chWhere);
          for (const out of channel.out) {
            if (typeof out !== "string") continue;
            if (!created.has(out)) {
              if (raw["created-particles"] !== undefined) problems.error(chWhere, `"${out}" is not in data/created-particles.json`);
              continue;
            }
            // a particle that decays at once is reported together with what it decays into, and so on
            const addWithDecays = id => {
              if (producible.has(id) || !created.has(id)) return;
              producible.add(id);
              const c = created.get(id);
              if (Array.isArray(c.decays) && isNumber(c.tau) && c.tau < 1e-12) {
                for (const d of c.decays) if (isObject(d) && Array.isArray(d.out)) d.out.forEach(addWithDecays);
              }
            };
            addWithDecays(out);
          }
        });
      }
    }
  }
  for (const id of CODE_CREATED_IDS) producible.add(id);

  // experiments.json
  const experiments = checkList("data/experiments.json", raw.experiments, EXPERIMENT_RULES, "id", problems);
  for (const exp of experiments) {
    const where = `data/experiments.json › "${exp.id}"`;
    for (const side of ["a", "b"]) {
      if (typeof exp[side] === "string" && species.size && !species.has(exp[side])) {
        problems.error(where, `"${side}": "${exp[side]}" is not in data/particles.json or data/materials.json`);
      }
    }
    const s = exp.speed;
    const keys = isObject(s) ? Object.keys(s) : [];
    if (!isObject(s) || keys.length !== 1 || !["delta", "beta"].includes(keys[0])) {
      problems.error(where, `"speed" must be { "beta": v/c } or { "delta": 1 − v/c }; found ${show(s)}`);
    } else if (!(isNumber(s[keys[0]]) && s[keys[0]] > 0 && s[keys[0]] < 1)) {
      problems.error(where, `"speed" → "${keys[0]}" must be a number above 0 and below 1; found ${show(s[keys[0]])}`);
    }
  }

  // glossary.json: { "key": { "title", "body", "cat"?, "color"? } }
  const glossary = new Map();
  for (const [key, entry] of checkMap(`data/glossary.json`, raw.glossary, CODE_ID_RULE, problems)) {
    const where = `data/glossary.json › "${key}"`;
    if (!checkEntry(entry, GLOSSARY_RULES, where, problems)) continue;
    const body = entry.body;
    if (!(valueOk(body, R.string) || (Array.isArray(body) && body.length > 0 && body.every(line => typeof line === "string")))) {
      problems.error(where, `"body" must be text, or a list of lines [ "…", "…" ]; found ${show(body)}`);
    }
    glossary.set(key, entry);
  }
  const needsHelp = (key, where) => {
    if (raw.glossary !== undefined && !glossary.has(key)) problems.error(where, `the help text "${key}" is not in data/glossary.json`);
  };
  for (const key of code.helpKeys) needsHelp(key, "the code (js/)");
  for (const page of PAGES) {
    for (const m of (pages[page] || "").matchAll(/data-help="([^"]*)"/g)) needsHelp(m[1], page);
  }
  if (raw.glossary !== undefined) {
    const without = [...created.keys()].filter(id => !glossary.has(id));
    if (without.length) problems.warn("data/glossary.json", `no help text for the created particles ${without.join(", ")}: tapping their tracks shows the general detector text`);
  }

  // discoveries.json
  const discoveries = checkList("data/discoveries.json", raw.discoveries, DISCOVERY_RULES, "key", problems);
  for (const item of discoveries) {
    const where = `data/discoveries.json › "${item.key}"`;
    if (typeof item.help === "string") needsHelp(item.help, where);
    if (!Array.isArray(item.matches)) continue;
    let canUnlock = false;
    let explained = false;
    for (const match of item.matches) {
      if (typeof match !== "string") continue;
      const element = /^([A-Z][a-z]{0,2})_([0-9]{1,3})$/.exec(match);
      if (created.has(match)) {
        if (producible.has(match)) canUnlock = true;
      } else if (element) {
        const el = elements.get(Number(element[2]));
        explained = true;
        if (!el || el.symbol !== element[1]) {
          problems.error(where, `"${match}" is neither a created particle nor an element written as Symbol_Z (like "Au_79")`);
        } else if (code.elementTokens.has(match)) {
          canUnlock = true;
        } else {
          problems.warn(where, `the simulator never reports "${match}" (it reports only ${[...code.elementTokens].join(", ")}), so this can never be unlocked`);
        }
      } else if (raw["created-particles"] !== undefined) {
        explained = true;
        problems.error(where, `"${match}" is neither a created particle nor an element written as Symbol_Z (like "Au_79")`);
      }
    }
    if (!canUnlock && !explained && raw["created-particles"] !== undefined) {
      problems.warn(where, "no collision channel or prompt decay produces any of its matches, so it can never be unlocked");
    }
  }

  const counts = {
    "particles": particles.length,
    "materials": materials.length,
    "particle-categories": new Set(particles.map(p => p.category)).size,
    "material-categories": new Set(materials.map(m => m.category)).size,
    "emissions": emissions.length,
    "created-particles": created.size,
    "experiments": experiments.length,
    "discoveries": discoveries.length,
    "help-texts": glossary.size
  };
  return { counts };
}

// ---- Reading the code and the pages ---------------------------------------------------------------
function scanCode(problems) {
  const files = listFiles("js").filter(f => f.endsWith(".js"));
  const all = files.map(f => readText(f)).join("\n");
  const dataJs = isFile("js/sim/data.js") ? readText("js/sim/data.js") : "";
  const targets = /const DATA_FILE_TARGETS = \{([\s\S]*?)\n\};/.exec(dataJs);
  if (!targets) problems.error("js/sim/data.js", "DATA_FILE_TARGETS not found (needed to check the pages' data links)");
  const matchesOf = (re, group = 1) => [...all.matchAll(re)].map(m => m[group]);
  return {
    files,
    dataNames: targets ? [...targets[1].matchAll(/"([\w-]+)"\s*:/g)].map(m => m[1]) : [],
    helpKeys: new Set([
      ...matchesOf(/openScienceHelpModal\("([^"]+)"\)/g),
      ...matchesOf(/GuideKey:\s*"([^"]+)"/g),
      ...matchesOf(/\bglossary\.(?!json\b)([A-Za-z_]\w*)/g)
    ]),
    elementTokens: new Set(matchesOf(/"([A-Z][a-z]?_[0-9]{1,3})"/g)),
    defaults: [...all.matchAll(/\b(particleId|materialId|projAId|projBId):\s*"([^"]+)"/g)].map(m => ({ field: m[1], id: m[2] })),
    createdByName: new Set(matchesOf(/CREATED_PARTICLES\.([A-Za-z_]\w*)/g))
  };
}

function parseAttrs(tag) {
  const attrs = {};
  const body = tag.replace(/^<[a-zA-Z]+/, "").replace(/\/?>$/, "");
  for (const m of body.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
  }
  return attrs;
}

// The file a <script src>, <link href> or <meta name="spacs-glossary"> tag points at, if any
function tagRef(tag) {
  const name = /^<([a-zA-Z]+)/.exec(tag)[1].toLowerCase();
  const attrs = parseAttrs(tag);
  let attr = null;
  if (name === "script" && "src" in attrs) attr = "src";
  else if (name === "link" && "href" in attrs) attr = "href";
  else if (name === "meta" && attrs.name === "spacs-glossary") attr = "content";
  if (!attr) return null;
  const url = attrs[attr];
  const external = /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url);
  let kind = "other";
  if (name === "script") kind = "script";
  else if (name === "meta") kind = "glossary";
  else if ("data-spacs-data" in attrs) kind = "data";
  else if (/\bstylesheet\b/i.test(attrs.rel || "")) kind = "style";
  else if (/icon/i.test(attrs.rel || "")) kind = "icon";
  return { attr, url, file: external ? null : url.split(/[?#]/)[0], external, kind, attrs };
}

const TAG_RE = /<(?:script|link|meta)\b[^>]*>/gi;
const refsOf = html => [...html.matchAll(TAG_RE)].map(m => tagRef(m[0])).filter(Boolean);

function checkPages(pages, code, counts, problems) {
  for (const page of PAGES) {
    const html = pages[page];
    if (html === undefined) continue;
    if (!/<meta name="spacs-build" content="[0-9a-f]*">/.test(html)) {
      problems.error(page, "the line <meta name=\"spacs-build\" content=\"\"> is missing from <head> (the update check needs it)");
    }
    const begins = [...html.matchAll(/<!-- BEGIN SHARED: ([\w-]+) -->/g)].map(m => m[1]);
    const ends = [...html.matchAll(/<!-- END SHARED: ([\w-]+) -->/g)].map(m => m[1]);
    for (const name of new Set([...begins, ...ends])) {
      if (begins.filter(n => n === name).length !== 1 || ends.filter(n => n === name).length !== 1) {
        problems.error(page, `the shared part "${name}" needs exactly one <!-- BEGIN SHARED: ${name} --> and one <!-- END SHARED: ${name} -->`);
      }
    }
    const seen = new Set();
    for (const ref of refsOf(html)) {
      if (ref.external) continue;
      if (!isFile(ref.file)) problems.error(page, `${ref.attr}="${ref.url}": file not found`);
      if (seen.has(ref.file) && ref.kind !== "icon") problems.warn(page, `"${ref.file}" is linked twice`);
      seen.add(ref.file);
      if (ref.kind === "data") {
        const name = ref.attrs["data-spacs-data"];
        if (!code.dataNames.includes(name)) {
          problems.error(page, `data-spacs-data="${name}": js/sim/data.js knows only ${code.dataNames.join(", ")}`);
        } else if (ref.file !== `data/${name}.json`) {
          problems.error(page, `data-spacs-data="${name}" must point at data/${name}.json, not ${ref.file}`);
        }
      }
    }
    for (const m of html.matchAll(/data-count="([^"]*)"/g)) {
      if (!(m[1] in counts)) problems.error(page, `data-count="${m[1]}": build.js can count only ${Object.keys(counts).join(", ")}`);
    }
  }
  if (pages[WELCOME_PAGE] !== undefined && !/<script type="application\/json" id="spacsPrefetch">/.test(pages[WELCOME_PAGE])) {
    problems.warn(WELCOME_PAGE, "<script type=\"application/json\" id=\"spacsPrefetch\"> not found: the mode pages will not be fetched in advance");
  }
  // Files no page uses (usually a forgotten <script> line)
  const used = new Set(PAGES.flatMap(p => (pages[p] ? refsOf(pages[p]) : []).filter(r => !r.external).map(r => r.file)));
  for (const file of [...listFiles("js"), ...listFiles("css"), ...listFiles("data")]) {
    if (/\.(js|css|json)$/.test(file) && !used.has(file)) problems.warn(file, "not used by any page");
  }
}

// ---- Writing the pages -----------------------------------------------------------------------------
function stampPage(html, stamps) {
  return html.replace(TAG_RE, tag => {
    const ref = tagRef(tag);
    if (!ref || ref.external || !stamps.has(ref.file)) return tag;
    const url = `${ref.file}?v=${stamps.get(ref.file)}`;
    return tag.replace(new RegExp(`(\\s${ref.attr}\\s*=\\s*")[^"]*(")`, "i"), (all, before, after) => before + url + after);
  });
}

function fillCounts(html, counts) {
  return html.replace(/(<span data-count="([\w-]+)">)[^<]*(<\/span>)/g,
    (all, open, name, close) => (name in counts ? `${open}${counts[name]}${close}` : all));
}

// The mode pages and the files they load that the welcome page has not loaded already (not the help
// texts, which load on the first "?")
function prefetchList(pages) {
  const welcomeUrls = new Set(refsOf(pages[WELCOME_PAGE]).map(r => r.url));
  const urls = [];
  for (const page of MODE_PAGES) {
    urls.push(page);
    for (const ref of refsOf(pages[page])) {
      if (ref.external || !["style", "script", "data"].includes(ref.kind)) continue;
      if (!welcomeUrls.has(ref.url) && !urls.includes(ref.url)) urls.push(ref.url);
    }
  }
  return urls;
}

function fillPrefetch(html, urls) {
  return html.replace(/(<script type="application\/json" id="spacsPrefetch">)[\s\S]*?(<\/script>)/,
    (all, open, close) => `${open}[\n${urls.map(u => JSON.stringify(u)).join(",\n")}\n]${close}`);
}

function compareSharedParts(pages, problems) {
  const parts = new Map(); // name → [{ page, lines, line }]
  for (const page of PAGES) {
    for (const m of pages[page].matchAll(/<!-- BEGIN SHARED: ([\w-]+) -->([\s\S]*?)<!-- END SHARED: \1 -->/g)) {
      if (!parts.has(m[1])) parts.set(m[1], []);
      // compared without the ?v= stamps, which build.js rewrites anyway
      const lines = m[2].replace(/\r\n/g, "\n").replace(/\?v=[0-9a-f]+/g, "").split("\n");
      parts.get(m[1]).push({ page, lines, line: pages[page].slice(0, m.index).split("\n").length });
    }
  }
  for (const [name, copies] of parts) {
    const first = copies[0];
    for (const other of copies.slice(1)) {
      let i = 0;
      while (i < first.lines.length && i < other.lines.length && first.lines[i] === other.lines[i]) i++;
      if (i === first.lines.length && i === other.lines.length) continue;
      const lineOf = (copy, j) => (j < copy.lines.length ? copy.lines[j].trim() || "(empty line)" : "(end of the part)");
      problems.error(`shared part "${name}"`, `differs between ${first.page} and ${other.page}:\n` +
        `    ${first.page} line ${first.line + i}: ${clip(lineOf(first, i))}\n` +
        `    ${other.page} line ${other.line + i}: ${clip(lineOf(other, i))}\n` +
        "    Make the same change in every page that has this part.");
    }
  }
}

const normalizeForBuildId = html => html
  .replace(/(<meta name="spacs-build" content=")[0-9a-f]*(">)/, "$1$2")
  .replace(/\?v=[0-9a-f]+/g, "");

function computeBuildId(pages) {
  const hash = crypto.createHash("sha256");
  const files = [...PAGES, ...ASSET_DIRS.flatMap(listFiles)].sort();
  for (const file of files) {
    hash.update(`${file}\0`);
    hash.update(PAGES.includes(file) ? normalizeForBuildId(pages[file]) : fs.readFileSync(abs(file)));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, BUILD_ID_LENGTH);
}

// Bytes a first visit downloads: the page, its styles, scripts and data (before compression)
function firstVisitBytes(page, html) {
  const files = new Set(refsOf(html).filter(r => !r.external && ["style", "script", "data"].includes(r.kind)).map(r => r.file));
  let bytes = Buffer.byteLength(html);
  for (const file of files) bytes += fs.statSync(abs(file)).size;
  return bytes;
}

// ---- The build ------------------------------------------------------------------------------------------
function build({ write, onWrite }) {
  const problems = new Problems();
  const code = scanCode(problems);
  const pagesIn = {};
  for (const page of PAGES) {
    if (isFile(page)) pagesIn[page] = readText(page);
    else problems.error(page, "page not found");
  }
  const { counts } = checkData(problems, code, pagesIn);
  checkPages(pagesIn, code, counts, problems);
  if (PAGES.every(page => page in pagesIn)) compareSharedParts(pagesIn, problems);
  if (problems.errors.length) return { problems };

  const stamps = new Map(ASSET_DIRS.flatMap(listFiles).map(file => [file, fingerprint(fs.readFileSync(abs(file)), STAMP_LENGTH)]));
  const pages = {};
  for (const page of PAGES) pages[page] = fillCounts(stampPage(pagesIn[page], stamps), counts);
  pages[WELCOME_PAGE] = fillPrefetch(pages[WELCOME_PAGE], prefetchList(pages));

  const buildId = computeBuildId(pages);
  for (const page of PAGES) {
    pages[page] = pages[page].replace(/(<meta name="spacs-build" content=")[0-9a-f]*(">)/, (all, a, b) => a + buildId + b);
  }
  const changed = PAGES.filter(page => readRaw(page) !== pages[page]);
  if (write) {
    for (const page of changed) {
      fs.writeFileSync(abs(page), pages[page]);
      if (onWrite) onWrite(page, pages[page]);
    }
  }
  const sizes = Object.fromEntries(PAGES.map(page => [page, { page: Buffer.byteLength(pages[page]), firstVisit: firstVisitBytes(page, pages[page]) }]));
  return { problems, buildId, changed, counts, sizes };
}

function printProblems(problems) {
  const indent = text => text.replace(/\n/g, "\n    ");
  for (const w of problems.warnings) console.log(`  warning: ${indent(w)}`);
  for (const e of problems.errors) console.log(`  ERROR:   ${indent(e)}`);
}

function printSummary(result) {
  const c = result.counts;
  console.log(`2D SPACS build ${result.buildId}`);
  console.log(`  data:  ${c.particles} particles, ${c.materials} materials in ${c["material-categories"]} categories, ` +
    `${c.emissions} emissions, ${c["created-particles"]} created particles, ${c.experiments} experiments, ` +
    `${c.discoveries} discoveries, ${c["help-texts"]} help texts`);
  console.log("  pages: " + PAGES.map(p => `${p} ${kb(result.sizes[p].page)}`).join(", "));
  console.log("  first visit (page, styles, scripts and data, before compression): " +
    PAGES.map(p => `${p.replace(".html", "")} ${kb(result.sizes[p].firstVisit)}`).join(", "));
}

// ---- Commands --------------------------------------------------------------------------------------------
function runBuild() {
  const result = build({ write: true });
  printProblems(result.problems);
  if (result.problems.errors.length) {
    const n = result.problems.errors.length;
    console.log(`\n${n} error${n > 1 ? "s" : ""}: nothing was written. Fix ${n > 1 ? "them" : "it"} and run node build.js again.`);
    process.exitCode = 1;
    return;
  }
  printSummary(result);
  console.log(result.changed.length ? `  updated: ${result.changed.join(", ")}` : "  the pages were already up to date");
}

function runCheck() {
  const result = build({ write: false });
  printProblems(result.problems);
  if (result.problems.errors.length) {
    console.log(`\n${result.problems.errors.length} error(s).`);
    process.exitCode = 1;
    return;
  }
  printSummary(result);
  if (result.changed.length) {
    console.log(`  NOT UP TO DATE: ${result.changed.join(", ")}. Run node build.js before uploading.`);
    process.exitCode = 1;
  } else {
    console.log("  everything is up to date");
  }
}

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".md": "text/plain; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

function runServe(args) {
  const lan = args.includes("--lan");
  const portArg = args.find(a => /^[0-9]+$/.test(a));
  let port = portArg ? Number(portArg) : 8080;
  const firstPort = port;

  const ownWrites = new Map(); // page → the text build.js wrote (its own writes do not trigger a rebuild)
  const result = build({ write: true, onWrite: (page, text) => ownWrites.set(page, text) });
  printProblems(result.problems);
  if (result.problems.errors.length) console.log("\nThe pages were not updated; the server starts anyway and rebuilds after every change.\n");
  else printSummary(result);

  const server = http.createServer((req, res) => {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache", ...headers });
      res.end(req.method === "HEAD" ? undefined : body);
    };
    if (req.method !== "GET" && req.method !== "HEAD") return send(405, "Method not allowed");
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname); // ?v=… is ignored
    } catch (err) {
      return send(400, "Bad request");
    }
    if (urlPath.endsWith("/")) urlPath += "index.html";
    const file = path.normalize(path.join(ROOT, urlPath));
    if (urlPath.includes("\0") || !file.startsWith(ROOT + path.sep) || path.relative(ROOT, file).split(path.sep).some(part => part.startsWith("."))) {
      return send(404, "Not found");
    }
    fs.stat(file, (err, stat) => {
      if (err) return send(404, `Not found: ${urlPath}`);
      if (stat.isDirectory()) return send(301, "", { Location: `${urlPath}/` });
      // Revalidated on every request, like GitHub Pages after its 10 minutes: a reload always shows the
      // newest files, and the update check sees the same 304 answers as online
      const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
      const headers = {
        "Content-Type": CONTENT_TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-cache",
        "ETag": etag,
        "Last-Modified": stat.mtime.toUTCString()
      };
      if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, headers);
        return res.end();
      }
      res.writeHead(200, { ...headers, "Content-Length": stat.size });
      if (req.method === "HEAD") return res.end();
      fs.createReadStream(file).pipe(res);
    });
  });

  server.on("error", err => {
    if (err.code === "EADDRINUSE" && port < firstPort + 10) {
      port += 1;
      server.listen(port, lan ? "0.0.0.0" : "127.0.0.1");
    } else {
      console.error(`Could not start the server: ${err.message}`);
      process.exit(1);
    }
  });
  server.on("listening", () => {
    console.log(`\nServing 2D SPACS at http://localhost:${port}/  (stop with Ctrl+C)`);
    if (lan) {
      const addresses = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === "IPv4" && !a.internal);
      for (const a of addresses) console.log(`  on a phone on the same Wi-Fi: http://${a.address}:${port}/`);
    }
    console.log("  Telegram needs an https address, so test inside Telegram with the uploaded version.");
    console.log("  Watching for changes: every saved file rebuilds the pages; then reload the browser.\n");
  });
  server.listen(port, lan ? "0.0.0.0" : "127.0.0.1");

  // Rebuild when a file changes
  let timer = null;
  const changed = new Set();
  const rebuild = () => {
    const names = [...changed];
    changed.clear();
    const r = build({ write: true, onWrite: (page, text) => ownWrites.set(page, text) });
    const time = new Date().toLocaleTimeString();
    console.log(`[${time}] ${names.join(", ")} changed`);
    printProblems(r.problems);
    if (r.problems.errors.length) console.log("  the pages were not updated (fix the errors above)");
    else console.log(`  rebuilt: build ${r.buildId}${r.changed.length ? `, updated ${r.changed.join(", ")}` : ""}`);
  };
  const onChange = (dir, filename) => {
    const name = filename ? (dir ? `${dir}/${filename}` : String(filename)).split(path.sep).join("/") : `${dir || "."}/…`;
    if (filename && (!/\.(html|css|js|json|svg|png|ico)$/i.test(name) || name === "build.js" || path.basename(name).startsWith("."))) return;
    if (ownWrites.has(name)) {
      try {
        if (readRaw(name) === ownWrites.get(name)) return; // build.js's own write
      } catch (err) {
        // deleted: rebuild
      }
    }
    changed.add(name);
    clearTimeout(timer);
    timer = setTimeout(rebuild, 300);
  };
  try {
    for (const dir of ["", "css", "data", "icons", ...listDirs("js")]) {
      if (dir && !fs.existsSync(abs(dir))) continue;
      fs.watch(dir ? abs(dir) : ROOT, (event, filename) => onChange(dir, filename));
    }
  } catch (err) {
    console.log(`(Watching for changes is not available here: run node build.js after each change. ${err.message})`);
  }
}

function main() {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 18) {
    console.error(`build.js needs Node.js 18 or newer (this is ${process.versions.node}).`);
    process.exit(1);
  }
  const [command = "build", ...args] = process.argv.slice(2);
  if (command === "build") runBuild();
  else if (command === "check") runCheck();
  else if (command === "serve") runServe(args);
  else {
    console.log([
      "Usage:",
      "  node build.js               check the data and update the pages (run after every change)",
      "  node build.js check         only check; change nothing",
      "  node build.js serve [port]  build, serve at http://localhost:8080 and rebuild on every change",
      "                              (add --lan to open it from a phone on the same Wi-Fi)"
    ].join("\n"));
    if (command !== "help" && command !== "--help" && command !== "-h") process.exitCode = 1;
  }
}

main();
