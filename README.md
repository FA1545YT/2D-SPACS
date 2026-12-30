# 2D SPACS v1.0release — Stable Beams

**2D SPACS** (Synchrotron Particle Accelerator & Collider Simulation) is an educational simulator of a
particle accelerator: a ring 25.13 km round (radius 4 km). Speed a beam up close to the speed of light
and watch it radiate, heat up and break apart, or smash two beams together and see what a detector
finds, with sound all the way. It runs in the web browser, on a phone or a computer, and as a
**Telegram Mini App**. It is published with **GitHub Pages**.

> **This is v1.0release, "Stable Beams": the first full release.** "Stable beams" is what the control room of
> the Large Hadron Collider announces when the beams are ready for the experiments. Before this release the
> whole app was tested once more, from the physics to the smallest phone screens, and the problems found were
> fixed: Back leads to the welcome page instead of out of the app, every popup can be read on a small phone, a
> phone can be held sideways, the hints tell the true odds, nothing found after a reset is lost, and the
> Telegram bot passes on photos and voice messages. The popups and Settings now work with a keyboard, and every
> control has a name for screen readers. All the changes, and the way from the first version to this one, are in
> [section 2](#2-whats-new-in-v10release-and-the-versions-before-it).

It is plain HTML, CSS and JavaScript: no framework and nothing to install. The three pages share their
styles and scripts, and every catalog (particles, materials, collision table, help texts, …) is a JSON
file that can be changed without touching the code. It started as one 355 KB HTML file (v0.36beta).

| Page | What it is | First visit (compressed, as GitHub Pages sends it) |
|---|---|---|
| `index.html` | Welcome page: choose a mode; Settings | 30 KB |
| `acceleration.html` | Acceleration Mode | 102 KB |
| `colliding.html` | Colliding Mode | 122 KB |

While the welcome page is open, the browser fetches the mode pages in the background (not when the
phone's Data Saver is on), so the chosen mode opens at once. The help texts behind the "?" buttons
(9 KB) are fetched the first time one is pressed.

The physics data were checked against the reference data of December 2026 (CODATA 2022, PDG 2026,
AME2020): see [section 13](#13-data-sources-and-simplified-models).

---

## Contents

1. [What the app does](#1-what-the-app-does)
2. [What's new in v1.0release, and the versions before it](#2-whats-new-in-v10release-and-the-versions-before-it)
3. [The folder](#3-the-folder)
4. [After every change: `node build.js`](#4-after-every-change-node-buildjs)
5. [Trying it on your computer or phone](#5-trying-it-on-your-computer-or-phone)
6. [Adding a material](#6-adding-a-material)
7. [Adding a particle, an experiment, a discovery or a help text](#7-adding-a-particle-an-experiment-a-discovery-or-a-help-text)
8. [The other data files](#8-the-other-data-files)
9. [Editing the pages, styles, scripts and sounds](#9-editing-the-pages-styles-scripts-and-sounds)
10. [Publishing on GitHub Pages](#10-publishing-on-github-pages)
11. [Telegram: the Mini App link, start links and sending files](#11-telegram-the-mini-app-link-start-links-and-sending-files)
12. [How the app behaves](#12-how-the-app-behaves)
13. [Data sources and simplified models](#13-data-sources-and-simplified-models)

---

## 1. What the app does

**The welcome page** has a card for each mode. The button below the cards opens **Settings** and shows
the current choices, for example "Sound: On · Graphics: Auto (High)".

**Acceleration Mode** (`acceleration.html`)
- Choose a **Particle Beam** (7 particles: electron, positron, proton, deuteron, triton, helion, alpha;
  1 to 1,000 of them) or a **Material Sphere** (50 materials in 8 groups: ions from helium to
  californium, small molecules, fullerenes, gold clusters, proteins and dust grains; it starts with
  gold-197), or give the sphere a custom mass.
- Choose a **goal speed** with the slider or the buttons (0.10c up to 1 − 10⁻¹³ c) and press ▶ Start.
  The beam reaches it in the time set with **Ramp Duration** (1 to 30 seconds), and the ring's magnets
  follow (optionally held to a real 16 T limit).
- **Viewport A** shows the ring from above; **Viewport B** shows the beam up close, coloured by its
  temperature.
- The readouts show the speed (β and γ), the revolutions, the synchrotron radiation, the temperature and
  the radiation dose in the control room, with a Geiger counter you can hear.
- Badges light up as each kind of secondary radiation starts: synchrotron light, delta rays,
  bremsstrahlung, spallation neutrons, pions and muons, the electron cloud, electron–positron pairs,
  stripped electrons and debris. Each has a "?" that explains it.
- Materials heat up, lose electrons and break apart. Nuclei go through four **spallation** stages; in the
  first, mercury-200 turns into gold.

**Colliding Mode** (`colliding.html`)
- Two beams meet **head-on** (A clockwise, B anticlockwise) or one hits a **fixed target**. Each can be any
  particle or material.
- **Famous experiments**, one tap each: the LHC Higgs hunt (proton + proton, 6.8 TeV per beam), the LEP
  boson factory (electron + positron, 104.5 GeV per beam), RHIC's quark-gluon plasma (gold + gold,
  100 GeV per nucleon) and superheavy fusion (calcium-48 on californium-249 → oganesson).
- With **Auto-Collide at Target Speed** on, the beams collide as soon as they reach the goal speed.
  **Trigger Collision Now** collides them at once, at whatever speed they have.
- The **live energy meter** shows the collision energy √s (√s_NN, per nucleon pair, for nuclei and
  anything heavier), with marks at the thresholds for Z⁰ + Higgs (216.3 GeV) and a top-quark pair (345 GeV).
- After a collision, Viewport B becomes a 4-layer **detector** like CMS at CERN (tracker, electromagnetic
  and hadron calorimeters, muon chambers). Tap a track to see what the particle is, its energy and its
  momentum; **Replay Impact** plays the collision again. The **event log** lists the newest 50 collisions:
  the process, every particle made, the decays at the collision point and the beam remnants.
- The **Rare Particle & Element Tracker** has 9 badges to find (table below). A new one plays a chime. A
  badge's "?" explains the particle or element, says whether you have found it and how to find it.
  Discoveries are kept after the app is closed; **Reset discoveries** under the badges starts over.

The nine discoveries, with the odds as measured in the app (at least 40,000 collisions each, 8,000 for gold on
gold):

| Badge | How to find it (short) |
|---|---|
| H⁰ Higgs | 🏆 LHC Higgs Hunt, about 1 collision in 12; or e⁻ + e⁺ head-on above √s = 216.3 GeV |
| Z⁰ | ⚡ LEP Boson Factory, about 1 in 3 (LHC about 1 in 10) |
| W± | 🏆 LHC Higgs Hunt about 1 in 4, ⚡ LEP about 1 in 8; two protons head-on at 0.9999c too |
| t / t̄ top quark | 🏆 LHC Higgs Hunt, about 1 in 8 |
| QGP | 🔥 Quark-Gluon Plasma, every collision (LHC: more than half) |
| Λ⁰ | 🔥 Quark-Gluon Plasma, every collision; or two protons head-on at 0.80–0.90c, about 1 in 5 |
| Au-79 gold | Acceleration Mode: Mercury-200 to 0.9999c or faster (γ = 15); or fuse copper-63 into tin-120 at 0.10c |
| Fl-114 | Fuse sulfur-32 into californium-249, or krypton-84 into platinum-195 (Fixed-Target, 0.10c) |
| Og-118 | ⚗️ Superheavy Fusion, every collision |

**On both mode pages**
- ▶ Start, ⏸ Pause and ↺ Reset. The line at the bottom says in words what is happening. The **Time Scale**
  slider sets how slow the motion is: 1× is 198.8 times slower than real time (a particle at the speed of
  light goes round 3,600 times a minute instead of about 715,700).
- The tabs at the top switch between the modes (your selections come along); the house button goes
  back to the welcome page.
- The **chart** buttons next to the readouts show the speed, γ, energy, temperature (or synchrotron
  power) and dose over the whole run, with the Key Moments marked.
- **⬇ Export**, after a run or as soon as there is a collision: the charts as a PNG lab report
  (1200 × 1400), the data as a CSV table, or, inside Telegram, both files sent to your chat. After a
  collision in Colliding Mode, also **💥 Download Collision**: a picture of the detector (Viewport B) with
  the collision's particles, which is sent to Telegram too.
- **Settings** (the gear in the top bar, or **Settings** in Telegram's ⋯ menu): **Sound** (On, No taps or
  Off) and **Graphics quality** (Auto, High, Medium or Low). The 🔊 button turns sound off and on again.
- The "?" buttons open short explanations (53 help texts).

---

## 2. What's new in v1.0release, and the versions before it

| Version | Name | What it brought |
|---|---|---|
| **v1.0release** | Stable Beams | The first full release: the whole app tested once more and the problems fixed, popups and pages that fit every screen, popups and Settings with the keyboard, names for screen readers, a bot that passes on photos, voice messages and files |
| v0.47prerelease | Collision Picture update | The collision's detector view (Viewport B) saved as a picture from Export and sent to Telegram; the bot answers any message and repairs its own connection to Telegram |
| v0.46prerelease | Discoveries & Safety update | Discoveries kept after closing and shared between phones in Telegram, a Reset button, a hint on every badge, an automatic check of every upload, a safer bot server |
| v0.45beta | Sound update | A sound for every tap and a Sound setting, the Material Sphere starting with gold-197, the fixes from the beta test |
| v0.41beta – v0.43beta | three pages | The app split into three pages with JSON catalogs, every number checked against the 2026 reference data |
| v0.36beta | one file | The first version: both modes in one HTML file of 355 KB |

### v1.0release: Stable Beams

v1.0 has no new particles and no new mode. It is the release in which what was there works as it should: after
v0.47prerelease the whole app went through a final test, and this version has the fixes.

#### What the app can do now

- **Accelerate** 7 particles, 50 materials or a sphere of any mass round a 25 km ring, up to 1 − 10⁻¹³ of
  the speed of light, and show how they radiate, heat up, lose electrons and break apart.
- **Collide** any two of them, repeat four famous experiments, and show what a detector sees: every
  particle, its energy and its momentum.
- **Collect** nine rare particles and elements. They stay on the device and, in Telegram, on all your phones.
- **Save** the charts, the data and the collision as files, or have them sent to your Telegram chat.
- **Explain** what happens with 53 help texts, and make it heard.
- **Fit** small phones, phones held sideways, tablets and large screens, in the browser and in Telegram.

#### What changed since v0.47prerelease

**Back and the popups**
- **Back works in every browser.** Outside Telegram it used to leave the app. Now it first closes an open
  popup, on the welcome page too, and then leads to the welcome page.
- **No popup is higher than the screen.** Long texts scroll inside it, and the ✕ can always be reached: on
  small phones, on phones held sideways and with large text. The charts fit too.

**Every screen size**
- A large phone held sideways, or a small laptop with a zoomed browser, gets the phone layout, which
  scrolls. Before, it got the computer layout with both pictures squeezed flat.
- The names of the detector's rings can be read on phones, and no button lies on them.
- The texts in the ring picture stay inside the ring, the yellow line that explains a break-up is shown
  whole, words and numbers in the cards no longer break in the middle, and the times under a chart no longer
  lie on each other.
- Everything that can be tapped is at least 24 × 24 pixels, and with text twice as large nothing is cut off.

**The run**
- **Ramp Duration is kept.** Every change of speed, up or down, takes the time that is set. Before, 0.10c was
  reached after 0.7 seconds although 30 were set, and slowing down from the top speed took 100 seconds
  although 1 was set. (⚗️ Superheavy Fusion now takes its 5 seconds too.)
- The goal speed starts at exactly 0.99c, and the slider ends at 1 − 10⁻¹³ c, like the last button.
- Moving the custom-mass slider starts a new sphere from rest, and the slider shows the mass of the chosen
  material.
- The line at the bottom says "Paused" when the run is paused, and keeps the result of a collision. With
  Auto-Collide off, it says that **Trigger Collision Now** is the next step.
- The pieces of a broken nucleus never carry more charge than there are protons left, "(16T LIMIT)" stays
  while the run is paused, and a phone with a 120 Hz screen shows as many sparks as any other.

**Colliding Mode**
- Tracks that run in a full circle no longer vanish at the end of the animation. One LHC collision in four
  had such a track.
- The event log keeps the newest 50 collisions. Before, it grew without end and made phones slow.
- The available energy Q of slow beams is shown in MeV, keV or eV instead of "0.00 GeV", and ↺ Reset sets the
  number of tracks back to 0.
- The hottest fireball has about 4 × 10¹² K, as gold on gold has at the real RHIC (before: 10¹³ K).
- The decay of a top quark names its b-jet, and pieces of nuclei have names instead of formulas.

**Discoveries**
- **The hints tell the true odds** (table in [section 1](#1-what-the-app-does)). Four were wrong: the Higgs
  (now 1 in 12, not 14), the Z⁰ at the LHC (1 in 10, not 9), the top quark (1 in 8, not 14) and the Λ⁰ from
  two protons (1 in 5, not 4).
- **Reset discoveries** also works on a phone whose clock is wrong: what is found after it is kept, and the
  old badges do not come back.

**Charts and Export**
- **⬇ Export** appears as soon as there is a collision, also during a run. Tapping it pauses the run.
- The charts picture lists up to 15 key moments and says how many more are in the CSV. Collisions soon after
  each other each get their mark, and the data of a run always begin with "Injection (t=0)".
- A logarithmic chart starts near the first real value, so the curve fills the picture.
- The CSV gives β with 15 decimals; close to the speed of light it used to say 1.000000000.
- Sending to Telegram: one sending at a time, no "Sent" without the server's answer, an end after 90 seconds
  of silence, and plain words when something goes wrong.

**Slow connections, older phones, other languages**
- While its files are on their way, a mode page says "Loading…". If one does not arrive, a message says so
  and offers **Reload**. Before, a missing script left a page that looked normal but did nothing.
- On iPhones with iOS 15 or older the Material Sphere froze, and up to iOS 15.3 the second page did not start
  properly. Both are fixed.
- Numbers look the same on every phone. On a phone set to German, 715,702 was written 715.702.
- A made-up word in a link, such as `?quality=constructor`, is ignored.

**Easier for everyone**
- Every list and slider has a name for screen readers, every page has a heading, and the result of each
  collision is announced to them.
- An open popup keeps the keyboard and gives it back to its button. The arrow keys work in Settings.
- Badges that are not lit yet have enough contrast to be read.

**Texts and numbers**
- The guide and the legend of the flying sparks name the colours that are really drawn, and the legend of the
  collision picture says that yellow dashes are photons.
- Very large energies and temperatures are written as powers of ten, in the line at the bottom too.
- The energy needed to remove the next electron was corrected for 11 ions (values from NIST), and the lower
  end of the fusion window is given as 0.086c.

**The Telegram bot** (its code is not in this repository)
- A bug report or an idea can be a photo, an album, a voice message, a video, a file or a sticker. Before,
  the bot did not answer and the report was lost.
- Long messages arrive whole. When a message is written without **Reply**, the bot asks whether to send it
  as a bug report or as an idea.

**For whoever changes the app**
- `build.js` reports a misspelt category and warns about a decay whose charge, baryon number or energy does
  not balance ([section 8](#8-the-other-data-files)).
- The names of experiments and badges are plain text now, without `<`, `>` or `"`. A name or symbol in a
  catalog can never run as code, even if the file was uploaded without `node build.js`.
- `node build.js serve` answers a strange address with "Not found" instead of stopping.

**Files changed:** the three pages; `css/base.css` and `css/simulator.css`; all scripts except
`js/shared/update-check.js`, `js/sim/audio.js`, `js/sim/help.js` and `js/sim/quality.js`;
`created-particles.json`, `discoveries.json`, `glossary.json` and `materials.json` in `data/`; `build.js`;
this README. The bot's server code (outside this repository) changed too.

**Checked** on 23 December 2026, on the finished files:
- More than 1,600 automatic checks of the app, its files and the bot's server pass: the older ones, and at least
  one new check for each problem that was fixed.
- In **Chromium** (the engine of Chrome, and of Telegram on Android) everything was tried, on screens from
  320 × 568 to 1920 × 1080, on phones held sideways and with text twice as large; in **WebKit** (the engine of
  Safari, here on Linux) and in **Firefox** the main paths through all three pages.
- About 280,000 numbers that the app shows (speed, γ, revolutions, magnetic field, radiated power, photon
  energy, temperature, √s, …), for every particle, material and pair, were calculated a second time without the
  app's formulas: no difference. In 142,956 collisions energy, momentum, charge and baryon number add up.
- A run of 32 minutes, a processor slowed 4 and 6 times, slow connections, no connection, and every script,
  style and data file missing once.
- Telegram, the bot and older iPhones were pretend ones. Real phones and the real Telegram were not part of this
  test.

#### The way to v1.0

1. **v0.36beta:** both modes in one HTML file of 355 KB.
2. **v0.41beta – v0.43beta:** three pages that share their styles and scripts, the data in JSON files,
   `build.js` to check them, and 37 corrected numbers. Then a beta test.
3. **v0.45beta:** sound, gold-197 as the first material, and the fixes from the beta test.
4. **v0.46prerelease:** discoveries that stay and follow you to your other phones, hints, the upload check,
   a safer bot server.
5. **v0.47prerelease:** the collision as a picture, and a bot that answers.
6. **v1.0release:** the final test and its fixes.

The rest of this section is the history: what each of these versions brought, as it was written then.

### v0.47prerelease: the Collision Picture update

**The collision as a picture.** After a collision that left tracks, ⬇ Export offers **💥 Download Collision
(PNG)**. It is the detector view (Viewport B) drawn afresh, 1200 pixels wide whatever the screen or graphics
quality, with every track complete and the layers' names readable over them. Around it are the projectiles,
the geometry and the beam's γ; √s (and √s_NN for nuclei, or the energy per nucleon for fusion) and Q; the
reaction and the process; a legend of the track colours; every particle made (unseen ones marked); the decays
at the vertex (rare particles in gold); and the beam remnants. **Send Files to My Telegram Chat** sends it
with the charts and the CSV. Only the collision on screen can be exported: after ↺ Reset or a new ramp it is
gone.

The Export summary names the collision ("Collision: p⁺ + p⁺ · √s 13.600 TeV · 34 tracks"), and ⬇ Export
is offered after any collision that left tracks, even one triggered right at the start of a run.

**The bot answers.** The bot used to answer only text beginning with exactly `/start`, and stayed silent
while Telegram had not yet been given its secret. Now any message in the bot's own chat ("start", "hi", …)
gets the welcome (in groups, such as the admin chat, only `/start` does); if Telegram sends without the
secret, the bot's server gives it to Telegram again by itself; if Telegram refuses the welcome, a plain
message says why; and the `/setup-webhook` page shows what Telegram reports about the bot (its name, where its
updates go, how many wait, the last error). The server also forwards the collision picture and tells the app
which files it sent; with an older server the app says the picture was not sent
([section 11](#11-telegram-the-mini-app-link-start-links-and-sending-files)).

**Files changed:** `js/colliding/detector.js` (it draws the picture; the live detector's drawing is now
shared with it), `js/colliding/collision.js` (each collision keeps the beam's γ and √s_NN),
`js/colliding/mode.js`, `js/sim/export.js`, `js/sim/telemetry.js` and `js/sim/controls.js` (the button, the Telegram file, Export
after any collision with tracks), the export popup of both mode pages and `css/simulator.css`. The bot's
server code (outside this repository) changed too.

**Checked:** 17 automatic checks of the collision picture (offered only with a collision on screen,
downloaded as a 1200-pixel PNG showing the tracks at any graphics quality, sent to Telegram, not claimed as
sent by an older bot server, gone after Reset, never in Acceleration Mode). The live detector view was
compared pixel by pixel before and after the change: identical. The bot server's code passed 51 checks with
Telegram replaced by a stand-in, and ran in Cloudflare's own runtime.

### v0.46prerelease: the Discoveries & Safety update

**Discoveries are kept.** Until now the badges of the Rare Particle & Element Tracker were forgotten when
the app was closed. Now they stay on the device. Inside Telegram they are also kept in Telegram's cloud
storage for your bot, so they appear on every phone you open the app on. A reset on one phone clears the
others too, and nothing found after a reset is lost. A visit that began before the update keeps what it
had found. (On a phone whose clock is wrong this is so only since v1.0release.)

**Reset discoveries**, under the badges, starts over. It asks first: the first tap turns it into
"Tap again to forget …", and only a second tap within 4 seconds forgets them. It appears once something
has been found.

**Hints.** Each badge's "?" now ends with whether you have found it (🔒 Not found yet / ✓ Found) and
**how to find it**. The odds in the hints were measured in the app. (v1.0release corrected four of them; the
table of all nine is in [section 1](#1-what-the-app-does).)

**An automatic check of every upload.** The new file `.github/workflows/check.yml` makes GitHub check each
upload, about half a minute after **Commit changes**, and email you if a file is missing, old, or inside a
folder by mistake ([section 10](#10-publishing-on-github-pages)). It changes nothing itself.

**A safer bot server.** The Cloudflare Worker behind the bot and "Send Files to My Telegram Chat" (its code
is not in this repository) now obeys only updates that carry a secret Telegram sends with them, refuses
Telegram launch data older than a day, and gives clearer messages: a player who never pressed Start in the
bot's chat is told to, `/start` works even without `APP_URL`, and the worker's own address lists any missing
setting. Its `/setup-webhook` link tells Telegram the secret
([section 11](#11-telegram-the-mini-app-link-start-links-and-sending-files)).

**Files changed:** `js/sim/discoveries.js` (keeping, syncing and resetting discoveries, the note under each
badge's help), `data/discoveries.json` (a new `hint` for every badge, required by `build.js`),
`colliding.html` and `css/simulator.css` (the Reset button and the note's look), `js/sim/help.js`,
`js/sim/controls.js`, `js/colliding/mode.js`, `js/sim/main.js` and `js/shared/platform.js` (connecting
them); new: `.github/workflows/check.yml`.

**Checked:** 33 automatic checks of the discoveries (kept after closing; Reset, and that one tap alone
forgets nothing; the hints; two tabs at once; two Telegram phones sharing one cloud, with resets and new
finds). The upload check was tried on a good upload and five broken ones: only the good one passes. The bot
server's code passed 40 checks with Telegram replaced by a stand-in.

### v0.45beta: the Sound update

v0.45beta gave the app sound: every tap is answered with a short, soft sound, and Settings lets you choose
what you hear.

#### What you hear

| When | What it sounds like |
|---|---|
| Tapping a plain button (1×, Use Preset, …) | a soft, short "tock" |
| Choosing one of several: the speed and quantity buttons, Particle Beam / Material Sphere, Head-On / Fixed-Target, chart tabs, the Settings choices, a list | a short rising blip |
| Turning a switch on / off (Auto-Collide, the 16 T limit) | two notes going up / going down |
| Letting go of a slider | a tiny tick |
| A popup opening / closing (help, chart, Settings, Export) | a rising / falling sweep with a breath of air |
| Opening a mode, or switching to the other one | a whoosh going up |
| Going Home | a whoosh going down |
| ▶ Start | four rising notes |
| ⏸ Pause | two falling notes |
| ↺ Reset, or the tab of the mode already open | a quick fall |
| A famous-experiment preset | two bright notes |
| A new discovery | a sparkling chime |
| Sound turned back on with 🔇 → 🔊 | two notes going up |

The simulation's own sounds stay as they were: the beam's hum at high speed, a click for every
revolution, the Geiger counter, collisions and break-ups. **Trigger Collision Now** and **Replay Impact**
have no tap sound, because the collision itself is heard.

#### Choosing what you hear

Settings (the gear on the mode pages, the settings button on the welcome page, or **Settings** in
Telegram's ⋯ menu) is now called **Sound & Graphics**, with a **Sound** row above Graphics quality:

- **On**: every sound. This is the start setting.
- **No taps**: no tap sounds; the beam, the Geiger counter, collisions and the discovery chime still play.
- **Off**: silence.

The choice is remembered on the device, also after the app is closed, and the welcome page's settings
button shows it ("Sound: On · Graphics: Auto (High)"). The 🔊 button of the mode pages is a shortcut: it
turns sound off (🔇), and back on to your last choice. Until v0.43beta, 🔊 was the only sound control,
and the app forgot it when it was closed.

#### How the sounds work

- The browser makes every sound itself at the moment it plays (the Web Audio API). There are no sound
  files: the whole sound engine adds about 5 KB to the download.
- Browsers let a page make sound only after a tap, so the first tap starts the sound engine.
- Every sound goes through one master volume and a limiter, so several sounds at once never crackle. On
  phones the volume is higher, because their speakers are small.
- The tap sounds are short (14 to 280 thousandths of a second; the discovery chime about half a second)
  and quieter than a collision. Their notes come from one pentatonic scale, so they sound well together.
- Nothing plays while the app is in the background. On an iPhone the silent switch silences the app too.

#### Also in v0.45beta

- **The Material Sphere starts with gold-197** (¹⁹⁷Au³²⁺, 196.9 u) instead of the C₆₀ fullerene, and the
  custom-mass slider starts at gold's mass. Accelerated far enough, gold goes through the four spallation
  stages: ¹⁹⁷Au → ¹⁹⁵Pt → ¹⁸⁹Ir → an iron core with α particles and nucleons → 77 free protons and
  112 free neutrons. The Gold badge still needs gold to be *made*, for example from mercury-200.
- **Settings** scrolls inside itself on small phones, so nothing is cut off.
- **This README** was rewritten from top to bottom.

**Files changed:** new `js/shared/sound.js` (the sound engine, the tap sounds and the Sound setting, on all
three pages); `js/sim/audio.js` keeps only the simulation's own sounds; sounds are asked for in
`js/sim/controls.js`, `js/shared/navigation.js`, `js/colliding/mode.js` and `js/sim/discoveries.js`;
`js/sim/main.js` and `js/welcome.js` start the engine; the Settings popup of all three pages and
`css/base.css` have the Sound choice; `js/acceleration/beam.js`, `js/acceleration/mode.js` and
`acceleration.html` start the Material Sphere with gold. How to change a sound:
[section 9](#9-editing-the-pages-styles-scripts-and-sounds).

**Checked:** 63 automatic checks of the sounds (which sound each tap plays on all three pages, On, No taps
and Off, the 🔊 button, the choice kept across pages and visits, the length and loudness of every sound),
on phone screens of 320 × 568 and 390 × 844 and on a computer.

#### Fixes from the beta test of 12 December 2026 (in v0.45beta)

- Auto-Collide waits until the beams reach the goal speed, so the presets collide at their real
  energies: LEP √s = 209 GeV, LHC 13.6 TeV, RHIC 200 GeV per nucleon pair, oganesson fusion 5.2 MeV per
  nucleon.
- Molecules, proteins and dust grains collide nucleon by nucleon: at 0.10c they make fragments, not Z⁰
  bosons or quark-gluon plasma. The energy meter shows √s_NN for them, as for nuclei.
- Every spallation stage balances: the same protons and neutrons on both sides.
- Every collision conserves energy, momentum, charge and baryon number. The tracks' energies add up to
  √s, and whatever a collision does not use flies on down the beam pipe as **beam remnants** (listed in
  the event log). Short-lived particles (W, Z, top, Higgs, …) decay at the collision point, and so do
  their short-lived products, so only long-lived particles leave tracks. LEP can make a Z⁰ together with
  a photon. Fusion gives neutrons and γ rays of a few MeV (the D–T neutron carries 14 MeV).
- Smaller fixes: a custom-mass sphere never turns into gold; the radiation badges use the energy per
  nucleon; tiny values are shown as powers of ten instead of 0.00; the CSV has the temperature and
  synchrotron-power columns; the meter's labels sit under their marks; on narrow phones the mode tabs,
  speed buttons and preset names fit.

### Earlier versions

- **v0.41beta – v0.43beta:** the app became three pages with shared styles and scripts, JSON catalogs,
  `build.js` and this README. Every number was checked against the December 2026 reference data
  (37 corrections), and then a beta test was run.
- **v0.36beta:** the first version, one HTML file of 355 KB.

All the earlier automatic checks (navigation, physics, the beta-test fixes) still pass with every
version above.

---

## 3. The folder

```
index.html            welcome page
acceleration.html     Acceleration Mode page
colliding.html        Colliding Mode page
build.js              checks the data and updates the pages (section 4); not used by the app itself
README.md             this file
.github/workflows/check.yml   checks every upload on GitHub (section 10); not used by the app itself

css/
  base.css            every page: colours, buttons, popups, Settings, page-change animations
  welcome.css         welcome page
  simulator.css       both mode pages

data/                 the catalogs: edit these to add things (sections 6–8)
  particles.json          particles for beams and projectiles (electron, proton, …)
  materials.json          materials for the Material Sphere and as projectiles (ions, molecules, clusters, grains)
  experiments.json        the famous experiments of Colliding Mode
  discoveries.json        the badges of the discovery tracker
  glossary.json           the help texts behind every "?" and every detector track
  emissions.json          the secondary radiation of Acceleration Mode
  created-particles.json  particles a collision can create, their decays and detector layer
  collision-matrix.json   what a collision makes, by pair family and energy
  labels.json             readable names for the code words (families, energies, detector layers, …)
  elements.json           element symbols and names, Z = 1 … 122

icons/                tab and home-screen icons

js/
  shared/             every page
    platform.js           storage, popups, Telegram Mini App (Back button, Settings button, haptics, colours)
    sound.js              the sound engine, the tap sounds and the Sound setting
    settings.js           graphics quality (Auto / High / Medium / Low) and the Settings popup
    navigation.js         page changes: cards, mode tabs, Home, Back
    update-check.js       notices a new upload and loads it (section 12)
  welcome.js          welcome page
  sim/                both mode pages: the shared simulator
    data.js               loads the data files
    core.js, state.js     constants, the ring, the state of a run
    telemetry.js          the readouts' values over time and the Key Moments
    help.js               the "?" popup (also for detector tracks and badges)
    discoveries.js        the discovery tracker
    audio.js              the simulation's sounds: beam hum, revolution clicks, Geiger counter, collisions
    physics.js            Reset, Pause and the physics step
    render.js             drawing both viewports
    readouts.js           the readouts and the radiation badges
    charts.js             the chart popup
    export.js             PNG, CSV and sending to Telegram
    quality.js            graphics quality on the mode pages (Auto)
    controls.js           buttons and sliders; what carries over between pages
    main.js               starts the page and runs the animation (loaded last)
  acceleration/       Acceleration Mode only: beam.js (physics), draw.js (drawing), mode.js (controls)
  colliding/          Colliding Mode only: collision.js (collisions, event log), detector.js (drawing, and the
                      collision picture of the export), mode.js
```

Each page loads its scripts in a fixed order (the `<script>` lines at the end of its `<head>`):

- `index.html`: `js/shared/platform.js`, `sound.js`, `settings.js`, `navigation.js`, `update-check.js`,
  then `js/welcome.js`.
- `acceleration.html`: the five shared files, then `js/sim/data.js`, `core.js`, `state.js`,
  `telemetry.js`, `help.js`, `discoveries.js`, `audio.js`, `physics.js`, `render.js`, `readouts.js`,
  `charts.js`, `export.js`, `quality.js`, `controls.js`, then `js/acceleration/beam.js`, `draw.js`,
  `mode.js`, and last `js/sim/main.js`.
- `colliding.html`: the same, with `js/colliding/collision.js`, `detector.js` and `mode.js`.

---

## 4. After every change: `node build.js`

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
  upload (section 12);
- the numbers on the pages are recounted, for example "Material Sphere (50)";
- the welcome page's list of files to fetch in the background is rewritten.

It also checks that the parts the pages share are still identical (section 9) and that every code word
the scripts use, such as a created particle's id, exists in the data.

Problems come in two kinds:

- **errors** (a required field is missing, a value is out of range, an id is used twice, an id points
  at nothing, a category is misspelt, a JSON syntax error): nothing is written until they are fixed;
- **warnings** (probably a mistake, but the app still works, for example a `mass_MeV` that does not
  match `mass_u`, a decay that does not balance, or a discovery that nothing can ever unlock): the pages are
  updated, but read them.

A JSON mistake (a missing comma, a comma after the last entry, a missing quote) is reported with the
line and column and the lines around it.

Two more commands:

```bash
node build.js check
```

checks only and changes nothing. It ends with "everything is up to date" when the pages are ready to
upload (exit code 1 otherwise).

```bash
node build.js serve
```

builds, then serves the app at http://localhost:8080 and rebuilds whenever you save a file (section 5).

Do not edit the `?v=…` stamps, the `spacs-build` fingerprint, the numbers inside
`<span data-count="…">` or the `spacsPrefetch` list by hand: `build.js` writes them.

---

## 5. Trying it on your computer or phone

The mode pages load their data files with `fetch`, so the app has to come from a web server. If you
open `index.html` straight from the disk, the welcome page works, but a mode page shows a message
saying that it needs a web server.

```bash
node build.js serve
```

Then open http://localhost:8080. Every time you save a file, the pages are rebuilt; reload the page in
the browser to see the change. For a different port: `node build.js serve 3000`. If the port is busy,
the next free one is used.

To try it **on your phone** (on the same Wi-Fi as the computer):

```bash
node build.js serve --lan
```

It prints addresses like `http://192.168.1.23:8080`; open one on the phone. Your computer's firewall may
ask whether to allow Node.js.

Outside Telegram the app works like a website: the browser's Back button and the Home button lead to
the welcome page. The Telegram parts (its Back button, the ⋯ menu, vibrations, sending files) only work
inside Telegram.

No sound? The app stays silent until the first tap (browsers allow sound only after one). Check
Settings → Sound, the 🔊 button and, on an iPhone, the silent switch.

**Automatic tests.** The separate `2D-SPACS-dev-tools` package (not part of this repository) has test
scripts that open the pages in a browser and check the controls, the physics, the sounds, the data and every
fix of v1.0release. Its `TOOLS.md` says how to run them.

---

## 6. Adding a material

Materials are in `data/materials.json`: a list `[ … ]` of entries `{ … }` separated by commas.

1. Copy an entry of the same kind (an atom, a molecule, a cluster, a grain) and paste it after the last
   entry of its category; mind the comma between entries.
2. Change the values (table below). The `id` must be new.
3. Run `node build.js` and fix whatever it reports.
4. Try it with `node build.js serve`, then upload (section 10).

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
| `symbol` | Shown in the lists and readouts, e.g. `"⁵⁸Ni¹⁵⁺"` (Unicode superscripts and subscripts). | Same as `name`. |
| `category` | The group it is listed under. | Exactly the same text as the other materials with its `catCode` (`build.js` reports a slip). |
| `catCode` | Its category (below). It also decides how it collides in Colliding Mode. | `C03` … `C10`. |
| `structure` | `atomic` (one atom), `molecular`, `cluster`, `macromolecule` or `dust_grain`. | One of those. |
| `mass_u` | Mass of the ion in u (atomic mass units): the atom's mass (AME2020) minus the missing electrons, `charge_e` × 0.000548580 u. For ⁵⁸Ni¹⁵⁺: 57.935342 − 15 × 0.000548580 = 57.927113. | Above 0. |
| `charge_e` | Charge it starts with, in e. | A whole number, 1 or more. |
| `max_charge_e` | Highest charge it can be stripped to while it is accelerated. | A whole number, 1 or more; for an atom, at most `Z`. |
| `Z`, `A` | Atomic number and mass number of its nucleus, used for nuclear reactions (fusion, spallation). Molecules, clusters and grains use a representative nucleus (C₆₀ has `Z` 6, `A` 12). | Whole numbers; `Z` 1 to 118. |
| `n_atoms` | Number of atoms in it (1 for an atom). | A whole number, 1 or more. |
| `bind_eV` | Energy in eV needed to remove its next electron. It decides whether electrons are stripped during acceleration. | Above 0. |
| `radius_m` | Radius in metres. It sets how fast it heats up and the stress on it in the bends. | Above 0. |
| `tensile_Pa` | Tensile strength in Pa, for things that can be torn apart (molecules, clusters, grains): it breaks when the stress in the bends or its temperature gets too high. Use `null` for a single atom. | `null` or above 0. |
| `T_break` | Temperature in K at which it breaks up (with `tensile_Pa`). It also sets the scale of the glow. | Above 0. |
| `emis` | Emissivity: how well it sheds heat as light. It sets the temperature it settles at. | Above 0, at most 1. |
| `color` | Colour of its dot and trail. | `"#RRGGBB"`. |
| `diss` | *Optional.* How it falls apart, e.g. `"C58+ + C2 dimer evaporation"`. For reference; not shown in the app. | Text. |
| `rayleigh_e` | *Optional.* Rayleigh charge limit in e. For reference; not shown in the app. | Above 0. |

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

## 7. Adding a particle, an experiment, a discovery or a help text

### Particles: `data/particles.json`

Particles are listed in Acceleration Mode's **Particle Beam** list and in both of Colliding Mode's
projectile lists.

| Field | Meaning |
|---|---|
| `id`, `name`, `symbol`, `color` | As for materials. |
| `category`, `catCode` | `"Leptons"` / `C01` (collides as a lepton) or `"Light Hadrons & Atomic Nuclei"` / `C02` (collides as a hadron). |
| `mass_u`, `mass_MeV` | Mass in u and in MeV/c² (`build.js` warns if they disagree). `mass_kg` is optional. |
| `charge_e` | Charge in e: a whole number, not 0 (an uncharged particle cannot be steered round the ring). |
| `Z`, `A`, `n_atoms` | 0 for a lepton; for a nucleus its Z, its A and 1. |
| `radius_m` | Radius in metres. |
| `is_hadron` | `true` or `false`. |
| `spin`, `norm_emit`, `dot_px` | *Optional:* spin; normalised beam emittance in m·rad; dot size in pixels. |

### Experiments: `data/experiments.json`

These are the **Famous Experiments** buttons of Colliding Mode.

```json
  {
    "id": "rhic_qgp",
    "label": "🔥 Quark-Gluon Plasma (¹⁹⁷Au + ¹⁹⁷Au)",
    "tag": "100 GeV/u • QGP",
    "geometry": "HEAD_ON",
    "a": "au197_ion",
    "b": "au197_ion",
    "speed": { "delta": 4.336e-5 },
    "note": "100 GeV per nucleon (√s_NN = 200 GeV), RHIC's top gold–gold energy"
  }
```

- `id` is the button's internal name: new, with letters, digits and `_`.
- `label` is the button's text and `tag` the small line under it: text without `<`, `>` or `"`.
- `geometry` is `HEAD_ON` (two beams) or `FIXED_TARGET` (`b` stands still).
- `a` and `b` are ids from `particles.json` or `materials.json`.
- `speed` is either `{ "beta": v/c }`, or, for speeds extremely close to light, `{ "delta": 1 − v/c }`
  (`{ "delta": 1e-13 }` means 1 − 10⁻¹³ c). For a real beam energy: γ = energy per nucleon ÷ mass per
  nucleon (about 0.931 GeV for nuclei, 0.938 GeV for a proton), then delta ≈ 1 / (2γ²). A 6.8 TeV proton
  has γ = 7247 and delta = 9.52e-9.
- `note` is an optional sentence, shown as the button's tooltip (and read out by screen readers): text like
  `label`.

### Discoveries: `data/discoveries.json`

These are the badges of the **Rare Particle & Element Tracker**.

```json
  {
    "key": "lambda_zero",
    "matches": ["lambda_zero"],
    "label": "Λ⁰",
    "title": "Strange Lambda Hyperon (Λ⁰)",
    "help": "lambda_zero",
    "helpLabel": "Lambda Hyperon",
    "hint": "Load 🔥 Quark-Gluon Plasma (every collision makes a Λ⁰), or …"
  }
```

- **`key`** is the name under which a find is remembered: new, and better not changed later (whoever has found
  it would lose it).
- **`label`** is the text on the badge, `title` its tooltip, and `helpLabel` the name of its "?" for screen
  readers: text without `<`, `>` or `"`.
- **`matches`** lists what unlocks the badge. A collision has to create one of them: either an id from
  `created-particles.json`, or one of the elements the simulator reports when it makes them:
  `Au_79` (gold, by fusion or by spallation in Acceleration Mode), `Fl_114` or `Og_118`.
  Other elements need a change in `js/colliding/collision.js`.
- **`help`** is a key in `glossary.json`: the text shown when the badge's "?" is tapped.
- **`hint`** says how to find it in the app. It is shown under that text, with "🔒 Not found yet" or
  "✓ Found". It is required, as text like `label`. If you change the presets or the weights `w` of
  `collision-matrix.json`, check that the hints (some give odds, such as "about 1 collision in 12") are
  still true.

`build.js` warns when nothing can ever unlock a badge.

### Help texts: `data/glossary.json`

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

## 8. The other data files

These drive the physics of Colliding Mode and are best changed with the physics at hand. `build.js`
checks every reference between them.

### `created-particles.json`

Every particle a collision can create (33 now). The entry's key and its `id` are the same word, the internal
name used in the other files. Each has:
- a `name` and a `symbol`, as for materials;
- `mass` in MeV, charge `q`, and baryon number `B` (optional, 0 if missing: 1 for p, n, Λ and Σ, −1 for
  p̄, the number of nucleons for nuclear pieces);
- lifetime `tau` in seconds (`null` = stable), and `th`, the energy in MeV needed to make it (for
  reference);
- the detector `layer` where its track ends, a category `cat` (a lower-case word like `"meson"`), and
  `"rare": true` for the ones shown in gold;
- its `decays`: a list of `{ "br": branching ratio, "out": [ids] }`. Each decay is picked as often as
  its `br` (they need not add up to exactly 1). Put the largest first: the event log shows it as the
  particle's main decay. An optional `label` replaces the list of products in the log, as text without `<`,
  `>` or `"` (the top quark has "W⁺ + b-jet (K⁻ + π⁺ + π⁰)").

`build.js` warns about a decay that changes the charge or the baryon number, or whose products are heavier
than the particle. It does not check the charge of a quark's decay, because the few particles that stand for
its jet cannot add up to ⅔ e.

A particle that lives less than 10⁻¹² s decays at the collision point, and so do its own short-lived
products (a Higgs → W⁺ e⁻ ν, then the W⁺ → hadrons); only the long-lived ones leave tracks.

### `collision-matrix.json`

What a collision makes, for each **pair family** (`LEP_LEP`, `LEP_HAD_NUC`, `HAD_HAD`, `HAD_HEAVY_ION`,
`HEAVY_HEAVY_ION`, `COMPOSITE_MESO`) and **energy regime** (`R1_ATOMIC_CHEM` … `R4_MULTI_TEV_FRONTIER`):
the mechanism `mech` and the possible outcomes (`channels`), each with a weight `w` and an optional
minimum energy `min` in MeV.

- `min` is compared with the kinetic energy that one colliding pair brings into the centre of mass.
  Nuclei, molecules and grains count per nucleon, because new particles are made in single
  nucleon–nucleon collisions (gold on gold at RHIC makes a plasma, not Higgs bosons). If no outcome of
  the regime is allowed, the collision uses the regime below.
- An outcome may name its own `mech`, shown in the event log as the process (for example
  "Quark Pair → Hadrons"); otherwise the regime's is used.
- The extra "shower" particles of a collision are added only while that energy can pay for their mass.
- Charge and baryon number are conserved: what an outcome does not make stays in the **beam remnants**,
  which fly on down the beam pipe (not drawn, listed in the event log). An outcome is allowed only if
  such remnants can exist and everything fits in √s.
- Energy and momentum are shared exactly, so the tracks and the remnants add up to √s.

### The rest

| File | What it holds |
|---|---|
| `emissions.json` | The secondary radiation of Acceleration Mode (synchrotron light, bremsstrahlung, …): when each starts and which badge it lights. |
| `labels.json` | Readable names for code words like `HEAVY_HEAVY_ION` or `DISPLACED_V0_TRACKER`. A missing one is shown with spaces for underscores (`build.js` warns). |
| `elements.json` | Symbol and name for Z = 1 … 122, used for fusion products. 119–122 have the temporary IUPAC names Ununennium, Unbinilium, Unbiunium and Unbibium. |

---

## 9. Editing the pages, styles, scripts and sounds

- **Texts and layout:** edit the HTML pages. Parts marked `<!-- BEGIN SHARED: name -->` …
  `<!-- END SHARED: name -->` appear in more than one page and must stay identical: change them in every
  page, and `build.js` reports any difference.
  - In all three pages: `head`, `settings-popup`, `update-bar`.
  - In both mode pages: `topbar`, `goal-speed`, `viewport-a`, `telemetry-1-2`, `telemetry-4-5`,
    `status-footer`, `help-and-chart-popups`, `export-popup`.
- **Styles:** `css/base.css` is used by all pages, `welcome.css` by the welcome page and
  `simulator.css` by both mode pages.
- **Scripts:** see the folder list in section 3. A new script needs a `<script src="…" defer>` line in
  the right place in the page's `<head>`. The scripts share one global scope, so a script can use what an
  earlier one defines; `build.js` reports scripts that no page uses.
- **Sounds:** the tap sounds are in `js/shared/sound.js`, in `UI_SOUNDS`.
  - Each sound is a few tones (`synthTone`: wave shape, pitch in Hz gliding from `f0` to `f1`, length
    `dur` in seconds, loudness `peak`) and puffs of filtered noise (`synthNoise`). Change the numbers to
    change a sound. Keep `peak` small (about 0.04–0.08): the master volume and the limiter come after it.
    `UI_VOLUME` sets the volume of all tap sounds together.
  - A control's code can choose its sound with `uiSound("start")` (▶ Start, ⏸ Pause, ↺ Reset, page
    changes, presets), or none with `tapAnswered()` (Trigger Collision Now and Replay Impact: the
    collision makes its own sound). Every other control gets the sound of its kind: a switch `toggleOn` or `toggleOff`; a tab,
    segment, speed button, list or option `select`; a slider, when let go, `tick`; any other button
    `tap`. Popups sound by themselves as they open (`open`) and close (`close`).
  - `eventSound("discovery")` is for moments of the simulation: heard unless sound is Off.
  - The simulation's own sounds (beam hum, revolution clicks, Geiger counter, collisions, break-ups) are
    in `js/sim/audio.js`.

Run `node build.js` afterwards in every case.

---

## 10. Publishing on GitHub Pages

1. Run `node build.js check`. It must end with "everything is up to date"; if it does not, run
   `node build.js`.
2. On GitHub, open the repository and choose **Add file → Upload files**.
3. Drag in **what is inside** the app's folder, not the folder itself: `index.html`,
   `acceleration.html`, `colliding.html` and the folders `css`, `js`, `data` and `icons` (`build.js` and
   `README.md` may go too; the app does not use them). They must land at the **top level** of the
   repository, next to the old `index.html`.
   - If the folder itself is dragged in, everything lands in a subfolder: the site keeps showing the old
     version.
   - Files with the same name replace the old ones. Nothing needs deleting.
   - Upload all three pages together whenever they changed: they carry the same build fingerprint, which
     the update check compares.
4. Press **Commit changes**. The new version is online a minute or two later.
5. Only the first time: **Settings → Pages → Deploy from a branch**, branch `main`, folder `/ (root)`.

The app is then at `https://<user>.github.io/<repository>/`. This address opens `index.html`.

*Optional:* an empty file named `.nojekyll` next to `index.html` makes GitHub skip its Jekyll step, so
uploads go live a little sooner. It is not needed, because no file name starts with `_`.

After an upload there is no need to change any link: pages that are already open, even in Telegram,
notice the new version (section 12). Because of the `?v=` stamps, phones download only the files that
changed: adding a material means `materials.json` and the three pages, not the whole app.

### The automatic upload check

`.github/workflows/check.yml` makes GitHub check every upload, on its own computers, about half a
minute after **Commit changes**. It changes nothing, and the site updates whatever it finds. It checks
that:

1. the app's files are at the top level of the repository, not inside a folder;
2. there is no second copy of the app inside a folder (left over from an upload into a folder);
3. `node build.js check` passes: the data are valid, and every file the pages name has the content they
   expect. So a file of a delivery that was not uploaded, or an old one, is found.

**Adding it, once:** on GitHub choose **Add file → Create new file**, type `.github/workflows/check.yml` as
the name (each `/` makes a folder), paste the content of the file, and press **Commit changes**. Uploading
the file with **Upload files** works too, but some computers hide folders whose name starts with a dot.
`build.js` must be uploaded with the app (the check runs it).

**When it finds a problem**, GitHub emails you (that is GitHub's usual setting) and shows a red ✗ next to
the upload. **Actions** at the top of the repository lists every check; open the red one to see which step
failed and why. The usual fixes: upload all the files of the delivery again, keeping their folders, at
the top level, all three pages together; or delete a leftover folder with an old copy of the app. A green
✓ means the upload is complete.

---

## 11. Telegram: the Mini App link, start links and sending files

**Mini App link.** In @BotFather the Mini App's address should be the site's address,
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

**Inside Telegram** the app opens at full height, in its own colours. It uses Telegram's Back button,
adds **Settings** to the ⋯ menu and gives small vibrations (haptic feedback) for the main buttons, choices,
collisions, discoveries and warnings; a downward swipe scrolls the app instead of closing it.

**Sending files.** In ⬇ Export, **Send Files to My Telegram Chat** (shown only inside Telegram) sends the
PNG and the CSV (and, after a collision, the collision picture), with Telegram's launch data that says who
you are, to a small server: a Cloudflare Worker whose address is `TG_EXPORT_WORKER_URL` at the top of
`js/sim/export.js`. The worker has the bot post the files to your chat and answers with the list of files
it sent; a worker from before v0.47prerelease ignores the picture, and the app then says so. Without an answer
the app gives up after 90 seconds. The worker's code is not part of this repository; if the bot changes, the
worker has to change with it.

The same worker also runs the bot: `/start`, **🐞 Report a Bug** and **💡 Suggest**. The replies go on to your
admin chat: texts (long ones too), photos and albums, voice messages, videos, files and stickers. When someone
writes without **Reply**, the bot asks "Shall I send this to the maker of 2D SPACS?" with two buttons, one for
a bug report and one for an idea. The worker's address is public (it is in the app's code), so two checks keep
strangers out:
- the export checks Telegram's signature on the launch data with the bot's token (Telegram's Mini Apps
  documentation: "Validating data received via the Mini App") and refuses launch data older than a day,
  so nobody can have files sent to someone else;
- the bot obeys only updates that carry a secret that Telegram sends with every update (`setWebhook` with
  `secret_token`; the worker makes it from the bot's token, or uses its `WEBHOOK_SECRET` if one is set), so
  nobody can pretend to be Telegram. The worker's `/setup-webhook` link tells Telegram the secret.

The worker's code with these checks, its settings and the steps to set it up are in the dev tools, folder
`telegram-worker/`.

**Discoveries in Telegram's cloud.** Inside Telegram (version 6.9 and newer) the discoveries are also kept
in Telegram's cloud storage for your bot, under the name `discoveries`, so they follow the player to their
other phones (section 12).

---

## 12. How the app behaves

**Moving between pages**
- **Back** (the browser's, Android's or Telegram's) first closes an open popup, then returns to the
  welcome page. Inside Telegram, Telegram's own Back button is used, and the page changes do not add
  entries to the history.
- **Switching modes** keeps your selections (below), and they are there again when you come back.
- **The tab of the mode already open** restarts that mode from rest.
- Choosing a mode on the welcome page starts a new run.

**A run**
- Every change of the goal speed, up or down, takes the time set with **Ramp Duration**.
- Another particle, another material or a custom mass starts a new run from rest.
- While a run is paused, the line at the bottom begins with "Paused". A run is also paused when the app goes to
  the background (another tab or app, the phone locked) and when **⬇ Export** is tapped.
- The event log keeps the newest 50 collisions.

**Screens**
- Phones have one long page that scrolls. The computer layout, where everything fits into the window and only the
  control panel scrolls, needs a window at least 900 × 750 pixels large; wider windows may be lower (960 × 690,
  1080 × 650, 1280 × 570).
- No popup is higher than the screen: what does not fit scrolls inside it.
- Everything that can be tapped is at least 24 × 24 pixels, and the text can be made twice as large.
- **Keyboard:** Tab reaches every button, list and slider, Esc closes a popup, and the arrow keys choose in
  Settings. An open popup keeps the keyboard until it is closed. Tapping a track needs a finger or a mouse, but
  the "?" buttons of the event log open the same explanations.
- **Screen readers:** every control has a name, and the result of each collision is announced.
- Numbers are written the English way on every phone: a comma between thousands, a point before decimals.

**When something does not load**
- While the scripts and data are on their way, a mode page says "Loading…".
- If a script, a style or a data file does not arrive, a message says so and offers **Reload**.
- A page that is open goes on working without the internet; only help texts that were not fetched yet are
  missing, and their popup says so.
- Older phones: the app does without the newer functions that iOS 15 and older do not have. iOS 13 and older are
  too old for Colliding Mode.

**What is remembered**

| What | For how long | Stored as |
|---|---|---|
| The Sound choice | across visits, on this device | `spacs.sound` (localStorage) |
| The Graphics choice, and the level Auto settled on | across visits, on this device | `spacs.quality.mode`, `spacs.quality.autoLevel` (localStorage) |
| Selections: particle or material, number of particles, custom mass, dipole limit, goal speed, ramp, time scale, chart mode, collider geometry and projectiles | while the app stays open (the browser tab or the Telegram window), on all its pages | `spacs.session` (sessionStorage) |
| Discoveries, and when they were last reset | across visits, on this device; inside Telegram also in the bot's cloud storage, so on all the player's phones | `spacs.discoveries` (localStorage); `discoveries` (Telegram CloudStorage) |

In a private window nothing is kept after it is closed.

**Sound**
- Browsers let a page make sound only after a tap, so the first tap starts the sound engine.
- **On**: every sound. **No taps**: the simulation's own sounds only (the beam's hum, a click per
  revolution, the Geiger counter, collisions, break-ups, the discovery chime). **Off**: silence; the 🔊
  button shows 🔇.
- Every sound goes through one master volume, a little louder on phones (their speakers are small), and
  a limiter that keeps loud moments from crackling.
- Sound stops while the app is in the background (another tab or app, Telegram minimized, the phone
  locked). On an iPhone the silent switch silences the app too.

**Graphics quality.** **Auto** (the default) draws at High and steps down to Medium, then Low, only if a
run is measurably slow and the lower level really makes it faster. The level it finds is remembered, and
now and then it tries one level up again. **High** is full resolution with glow effects, **Medium** draws
the viewports at 75 % resolution, **Low** at 50 % and without glows. The physics and the numbers are the
same at every level. A link can choose a level: `?quality=low` (or `high`, `medium`, `auto`).

**Updates.** The pages check for a new upload when they start, and whenever the app comes back to the
screen (at most once a minute). A page nobody has touched yet reloads at once. Otherwise a small bar
offers **Reload**, so a run is never lost.

**Page changes** come in two steps. The page you leave animates first: the chosen card stays lit while
the rest fades, the mode tab lights up while the content fades, or the simulator fades out for Home.
Then the next page opens; while it builds (a fraction of a second on a phone), the screen holds still on
the last picture, and then the new page comes in. The browser animates this (cross-document view
transitions); browsers without them get the same steps, with the new page animating itself. With
"Reduce motion" on in the phone's settings, pages change at once. The timings are `LEAVE_MS` in
`js/shared/navigation.js` and the "PAGE CHANGES" part of `css/base.css`.

---

## 13. Data sources and simplified models

The numbers were checked in December 2026 against the current editions, and corrected where they
differed:

- **Beam particles** (`particles.json`: electron, proton, deuteron, …): CODATA 2022 (NIST).
- **Ions** (`materials.json`): AME2020 atomic masses minus the missing electrons (`charge_e` × 0.000548580 u).
  Electron binding energies (below 10⁻⁴ u) are left out. Tc-99m includes its 142.68 keV isomer energy. For
  single atoms, the energy to remove the next electron (`bind_eV`) is NIST's ionization energy, to within 1 %.
- **Created particles** (`created-particles.json`: W, Z, Higgs, top, τ, kaons, Λ, …): masses, lifetimes
  and branching ratios from the PDG 2026 Review of Particle Physics.
- **Reaction thresholds** (`collision-matrix.json`): W pair 160.7 GeV, Z + Higgs 216.3 GeV, top pair 345.2 GeV.
- **Experiment presets** (`experiments.json`): the real beam energies: LHC 6.8 TeV per beam (2022–2026),
  LEP 104.5 GeV per beam (2000), RHIC 100 GeV per nucleon, and Dubna's ⁴⁸Ca beam at about 5.2 MeV/u.
- **Help texts** (`glossary.json`): discovery history (Fl, Og, gold), the CMS detector, and the ICRP 103
  dose limits in the dosimeter text.

Some parts stay simplified on purpose, to keep the game playable:

- the four-stage spallation cascade of Acceleration Mode;
- the fusion window, 3.5–9.5 MeV/u for every pair (real Coulomb barriers depend on the pair; superheavy
  experiments use about 4.8–5.7 MeV/u, because a hotter nucleus splits apart);
- the weights `w` of the outcomes, which are chosen for the game, not measured cross sections;
- how many shower particles a collision makes and how the energy is shared among them (energy, momentum,
  charge and baryon number add up exactly, but the energy spectra are not measured ones);
- the temperature of a collision: a simple formula with a limit of 4 × 10¹² K, about what gold on gold reaches at
  RHIC;
- the radiation dose: a formula made for the game. Only its scale is real: 0.12 µSv/h is a typical natural
  background, and at 1 and 50 mSv/h the yearly limits of the public and of a radiation worker are reached in one
  hour;
- when a sphere loses its electrons;
- the radii and break-up temperatures of the materials: typical values, not measured for exactly these ions;
- the top speeds: 1 − 10⁻¹³ c cannot be reached in a real 4 km ring (electrons would lose about 54 TeV
  per turn to synchrotron light, and protons would need 2,500-tesla magnets);
- time: the default slow motion is 198.8 times slower than real time;
- molecules and grains are torn apart by the stress of the bends ("tidal" break-up), which becomes large
  at the app's near-light speeds;
- the Higgs lifetime is the Standard Model value (1.6 × 10⁻²² s); it is too short to be measured directly;
- the detector guide gives CMS's beam pipe as 2.9 cm (its radius until 2013; it is 2.2 cm now).
