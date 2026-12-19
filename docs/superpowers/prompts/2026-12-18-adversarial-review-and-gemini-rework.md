# Brief: adversarial review → new Gemini concept art → rebuild

You are a senior product designer and front-end engineer working on **Tessera**, a photo jigsaw
(web → PWA → native iOS via Capacitor). You have three jobs, in order:

1. **Review the game adversarially**: as its harshest competent critic, against the leading jigsaw
   apps.
2. **Generate a new concept-art set and new functional designs in Gemini**, driven by what the
   review finds.
3. **Rebuild the app's UI from that new art.**

**The current visual design is discarded.** Its fonts, palette, layouts and any earlier comps or
concept art are not a reference and must not anchor the new direction. What survives is how the
game *works*: the engine, the snap, the tray model and the invariants in §5. Everything a player
sees is open.

---

## 0. Before you start

- Work from GitHub `main` (`NCSTATEPACK16/Tessera`) on your own branch. Commit nothing to `main`.
- Read these for **how the game works and who it's for**. They are not a visual reference.

| # | File | Why |
|---|---|---|
| 1 | `docs/Tessera Design Doc.dc.html` | The locked engine, interaction and behaviour spec. **Gitignored: it exists only on the owner's machine.** If it is missing, say so and don't guess what it contains. Its visual tokens are superseded by this brief; its behaviour is not. |
| 2 | `CLAUDE.md` | Invariants, hard numbers, coordinate spaces, test gates. Non-negotiable. |
| 3 | `PRODUCT.md` | Users, positioning, voice, commitments (skip its visual notes). |
| 4 | `docs/superpowers/research/2026-12-14-adversarial-puzzle-app-review.md` | December competitor and player-sentiment review. Start here; don't redo it. |
| 5 | `docs/superpowers/specs/2026-12-14-store-copy.md` | Voice and the claims we can make. |

Code:
- **Restyle freely:** `src/ui/` (screens), `src/ui/kit/` (components), `src/ui/theme.css` (tokens),
  `src/main.tsx` (font imports).
- **Do not restyle; read only:** `src/render/` (the canvas), which includes `src/render/light.ts`
  (the light system).
  - The light *colour* may follow the new art, through a token the renderer reads.
  - The light *behaviour* (intensities, timing, when it fires) stays.

---

## 1. The product, in one screen

- **Thesis: progress is literally light.** The board starts dark and the assembled photo lights up
  as pieces are placed. The light is drawn on the canvas.
- **The snap is the product.** It uses a spring (520 / 26), a lift (1.06 scale, 8pt above the
  finger) and a synthesised pitch ladder. It must feel complete on a silent iPhone, where there are
  no haptics in the web build.
- **Audience:**
  - wind-down solo players aged 35–65 on an iPad;
  - daily-habit players;
  - people making puzzles from their own photos.
  - They dislike pressure and competition, and their eyesight is not always good.
- **Features the new design must house:**
  - Today / Puzzles / Collection;
  - the daily puzzle with streak, free freezes, repair and a calendar;
  - Classic and Zen modes;
  - a tray with lenses (edges, corners, six colour bins, recent, region);
  - pinned shelf, multi-select and pull-out groups;
  - 3-tier hints, Comfort mode, the Puzzle Card, the Collection wall;
  - a guided 12-piece first run;
  - upload your own photo (including HEIC);
  - 30 curated photos in `assets/curated/`.
- **Commitments:** no ads, and no lose state anywhere.
- **Voice:** plain, warm, never cute; sentence case; no exclamation marks.

---

## 2. Job 1: the adversarial review

**Stance.** Assume Tessera loses to Magic Jigsaw Puzzles, Jigsaw Puzzles Epic, Easybrain and
Jigsawscapes until the evidence says otherwise. The December report found Tessera's interaction
model ahead of the field. Your job is to find what that report missed or got wrong, especially:

- **First 60 seconds.** Cold open, the guided twelve, and how fast the first puzzle starts. Would a
  65-year-old on an iPad know what to do?
- **Readability.** Contrast at Dynamic Type 200%; type size and weight for older eyes.
- **Tray on phone.** The sideways strip: discoverability of "pull up", the peek height, and chips
  that are too small at 250 pieces.
- **Light.** Does any glow read as a flash?
- **Retention without pressure.** The streak UI, the Collection wall as a possession, and the
  missing relatedness features (gifting, a share card).
- **Accessibility.** VoiceOver, 44pt (60pt in Comfort) targets, colour never the only signal,
  reduced motion.

**Method.**
- Run the app (`npm run dev`, or https://tesserapuzzle.netlify.app) at phone 390×844 and iPad
  1180×820.
- Screenshot every screen.
- Walk the three user journeys in `PRODUCT.md`.
- Cite a file and line for every code claim and a source for every market claim.
- Mark anything you did not verify as **unverified**.

**Output.** Write `docs/superpowers/research/<date>-adversarial-review-2.md` containing:
- a one-paragraph verdict;
- a ranked findings table with columns `#`, Finding, Evidence, Severity (blocker / major / minor),
  Fix, and Effort (S / M / L);
- a section on what *not* to change, with the evidence for each.

The findings are the design brief for Job 2.

---

## 3. Job 2: new concept art and functional designs, in Gemini

Generate everything with Gemini's image generation. Concept art sets the *feel*; functional designs
show *exactly what is on each screen and what it does*. You need both.

### 3a. Three directions, then one

1. **Generate three distinct art directions.** For each, make:
   - a mood frame: the board mid-solve, lit;
   - an app icon;
   - a palette sheet with hex values;
   - a type specimen naming real, OFL-licensed fonts.
   - The directions should differ in material, palette and type, not in small tweaks.
2. **Critique each direction against Job 1's findings and §1's audience**, in a table:
   - readability for older eyes;
   - how strongly it expresses the light thesis;
   - whether the photo still owns the colour;
   - how it differs from the four competitors;
   - whether it can actually be built in CSS plus canvas.
3. **Recommend one and stop for the owner's pick.** Don't go further until the owner chooses.

### 3b. The chosen direction, in full

**Concept art** (the feel):
- the icon at 1024² master, plus splash/launch;
- the hero board, mid-solve and complete;
- light and motion storyboards for pick-up, snap, edge complete and puzzle complete;
- the Puzzle Card;
- the Collection wall.

**Functional designs** (the screens), at phone 390×844 and iPad 1180×820. Show every state: empty,
loading, error, in progress, done.
- **Today:** daily, streak and calendar, Continue.
- **Puzzles:**
  - the upload card, idle / busy / HEIC error;
  - the curated shelves using the real photos;
  - the Continue rail.
- **Setup:** crop, piece count, mode, more options.
- **Play:**
  - top bar with zoom − and + and Fit;
  - tray strip on phone, dock on iPad;
  - each lens;
  - select mode and the shelf;
  - hint tiers;
  - the pause sheet.
- **Completion:** the Card, the Collection wall.
- **First run:** the guided twelve, with its four beats.
- **Settings and Comfort mode,** shown side by side with standard.

**Annotations on every functional design:**
- the tokens used;
- touch-target sizes;
- accessible names;
- which review finding each choice answers.

### 3c. Reproducible and saved

- Save every image to `docs/superpowers/concept/<date>-<direction-slug>/NN-short-slug.png`.
- Record the exact Gemini prompt for each image in `prompts.md` in the same folder, so any image
  can be regenerated or varied.
- Use real copy in the voice above (no lorem ipsum) and the real curated photos.
- Never invent testimonials or metrics.

---

## 4. Job 3: rebuild from the new art

1. **Spec first:** `docs/superpowers/specs/<date>-gemini-rebuild-design.md`.
   - The complete token set: colour, type, radius, spacing, shadow and light colour.
   - Fonts, bundled with `@fontsource`. **Never** load fonts from a CDN at runtime, because the
     Capacitor shell hangs on cross-origin stylesheets.
   - Measured contrast numbers: 4.5:1 for text against every surface it sits on.
   - Screen-by-screen build notes, each linked to its functional design.
2. **Owner approval,** then build on a branch in small PRs:
   1. tokens and fonts;
   2. kit components;
   3. screens;
   4. icons and splash.
3. **Rewrite `DESIGN.md`** to describe the new system as shipped.

---

## 5. What survives: functional invariants

These are about behaviour, not looks. Each one has failed silently before, and `CLAUDE.md` has the
full list.

- **The board never re-renders through React.**
  - Pieces move at 60fps on the canvas.
  - React reads summary state only.
  - Board, tray chips and group chips stay canvas, never DOM.
- **An idle board draws nothing.**
  - No continuous animation in play chrome.
  - No CSS glow over the board; light is the canvas's job.
- **Tray lenses filter but never reorder.** The canonical order never reflows.
- **Phone tray:** horizontal strip, `touch-action: pan-x`, pull up to take a piece. **iPad dock:**
  `pan-y`, pull sideways. Never `touch-action: none` on chips.
- **One touch never moves the camera.** Two fingers or the zoom buttons do.
- **Colour is never the only signal.**
  - Edge pieces carry a notch glyph.
  - Colour bins carry numerals.
  - Badges carry words.
- **Touch targets:** 44pt floor, 60pt in Comfort, all through one token. Comfort mode is **one
  flag**.
- **The per-photo accent's contrast is measured at runtime** (`ensureContrast`). Keep that pass,
  whatever the new palette is.
- **Light levels:**
  - The snap glints and only the finish blazes.
  - Comfort and reduced motion dim all light.
  - No flashes.
- **No `localStorage` for session state.**
- **No lose state, no bounce-back, no ads, no loss-framed streak copy.**
- **Hard numbers in `CLAUDE.md` don't change** in a visual rebuild: snap tolerances, spring, lift,
  zoom range, piece ceiling.
- **Browser tests select by accessible name.** If a name changes, update the specs in the same PR.

---

## 6. Gates

| When | Command |
|---|---|
| Every change | `npm run typecheck && npm test && npm run test:browser:smoke` |
| Before each PR | `npm run test:browser` |
| End of each phase | `npm run test:browser:full` and `npm run build` (bundle budget) |
| By hand | Real iPhone and iPad. Light and snap feel can only be judged on glass. |

`test/browser/dynamic-type.spec.ts` and `test/browser/invariants.spec.ts` are the two most likely
to catch a rebuild going wrong.

---

## 7. Deliverables

- [ ] `docs/superpowers/research/<date>-adversarial-review-2.md`
- [ ] Three directions plus a critique table; the owner's pick recorded
- [ ] The chosen direction's concept art and functional designs, with `prompts.md`
- [ ] `docs/superpowers/specs/<date>-gemini-rebuild-design.md`, approved
- [ ] Rebuild PRs (tokens+fonts → kit → screens → icons), every gate green, device screenshots in
      each
- [ ] `DESIGN.md` rewritten for the new system
- [ ] A one-paragraph summary for the owner: what changed, and what still needs their decision
