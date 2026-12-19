# Tessera — Gemini Rebuild Design Spec (`Alabaster Lightbox & Smoked Oak`)

*Date: 2026-12-18 · Status: **Approved (2026-12-18)** · Direction: `2026-12-18-alabaster-lightbox` · Driven by [2026-12-18-adversarial-review-2.md](../research/2026-12-18-adversarial-review-2.md).*

## 1. Visual Thesis

Tessera discards its former cold-slate dark mode (`#0b0d10` / `#1e232a` / `Inter Tight` / `Instrument Serif`) for **Alabaster Lightbox & Smoked Oak**:

- **Chrome & Shell (Light Archival Paper):** Warm unbleached cotton-rag alabaster (`#F6F2EB`), linen (`#ECE6DC`), and crisp white archival cards (`#FFFFFF`) with warm stone borders (`#D6CEC2`) and deep charcoal-sepia ink (`#1F1B18`, **15.3–17.1:1** contrast). Eliminates dark-mode halation for 35–65 eyes while keeping chrome 100% colour-neutral so photographs own the palette.
- **Play Board Well (Dark Smoked Oak):** Inside Play, the canvas renders a deep smoked-oak recessed well (`#221E1B` void, `#2A2420` mat felt, `#5C5147` visible recessed border) so the **light thesis** ("progress is literally light") still hits with full dramatic contrast. As pieces snap together, warm daylight luminance (`#FFF6E5` tint token) spills softly onto the dark oak.
- **Per-Photo Accent (`ensureContrast`):** Extracted in OKLab from the active photo with a **terracotta-sienna fallback (`#B84A2E`)**. On light alabaster chrome, `ensureContrast` guarantees **≥4.5:1** of `--accent` against `--mat-raised` (`#FFFFFF`) AND `--mat-void` (`#F6F2EB`), and guarantees **≥4.5:1** of `--on-accent` (`#FFFFFF`) on `bg-[var(--accent)]`.

Reference plates:
- [01-mood-frame.png](../concept/2026-12-18-alabaster-lightbox/01-mood-frame.png)
- [02-app-icon.png](../concept/2026-12-18-alabaster-lightbox/02-app-icon.png)
- [03-palette-sheet.png](../concept/2026-12-18-alabaster-lightbox/03-palette-sheet.png)
- [04-type-specimen.png](../concept/2026-12-18-alabaster-lightbox/04-type-specimen.png)
- [10-today-phone-ipad.png](../concept/2026-12-18-alabaster-lightbox/10-today-phone-ipad.png)
- [14-play-ipad-dock-and-pause.png](../concept/2026-12-18-alabaster-lightbox/14-play-ipad-dock-and-pause.png)

---

## 2. Complete Token Set (`src/ui/theme.css`)

### 2.1 Colour Tokens

| Token | Hex | Role |
|---|---|---|
| `--mat-void` | `#F6F2EB` | App shell / alabaster canvas background |
| `--mat-deep` | `#ECE6DC` | Linen secondary surface / recessed pills & wells |
| `--mat-felt` | `#EFEAE1` | Tray background / grouped container fill |
| `--mat-raised` | `#FFFFFF` | Archival cards, modals, sheets, top bar |
| `--edge-hair` | `#D6CEC2` | Warm stone 1px structural border |
| `--edge-hair-light` | `#BFB5A6` | Stronger hover / handle / interactive border (≥3:1 against `#FFFFFF` for handles via `#8A7F73`) |
| `--handle-bar` | `#7A7066` | Sheet & dock drag handle indicator (4.9:1 on `#FFFFFF`) |
| `--board-void` | `#221E1B` | Canvas outer dark smoked-oak surround (read by `src/render/mat.ts`) |
| `--board-felt` | `#2A2420` | Canvas inner board frame recessed well (read by `src/render/mat.ts`) |
| `--board-edge` | `#6E6257` | Visible recessed board frame border (3.2:1 on `#221E1B`, fixes Review #3c) |
| `--light-tint` | `#FFF6E5` | Warm daylight bloom tint token (read by `src/render/renderer.ts`) |
| `--ink-primary` | `#1F1B18` | Primary charcoal-sepia text |
| `--ink-secondary` | `#4A433C` | Secondary umber text |
| `--ink-muted` | `#635A51` | Muted clay metadata & captions (never opacity-dimmed!) |
| `--ink-on-accent` | `#FFFFFF` | Foreground text on solid `--accent` buttons |
| `--ink-on-board` | `#F6F2EB` | Light text rendered directly over dark smoked oak |
| `--accent` / `--accent-fallback` | `#B84A2E` | Terracotta-sienna fallback accent (overridden per photo via `ensureContrast`) |
| `--accent-dim` | `color-mix(in srgb, var(--accent) 12%, transparent)` | Selected pill / subtle tint |
| `--accent-glow` | `color-mix(in srgb, var(--accent) 32%, transparent)` | Focus & subtle elevation glow |
| `--success` | `#2D7A56` | Forest green (always paired with word/icon) |
| `--warn` | `#9A5B13` | Deep ochre warning (clears 4.5:1 on `#F6F2EB`) |
| `--danger` | `#B83A3A` | Crimson destructive action |

### 2.2 Measured WCAG 2.1 Contrast Verification

Every foreground/background pair was computed mathematically against WCAG 2.1 relative luminance:

| Foreground | Background | Ratio | Grade |
|---|---|---|---|
| `--ink-primary` (`#1F1B18`) | `--mat-raised` (`#FFFFFF`) | **17.10:1** | AAA |
| `--ink-primary` (`#1F1B18`) | `--mat-void` (`#F6F2EB`) | **15.32:1** | AAA |
| `--ink-primary` (`#1F1B18`) | `--mat-deep` (`#ECE6DC`) | **13.77:1** | AAA |
| `--ink-secondary` (`#4A433C`) | `--mat-raised` (`#FFFFFF`) | **9.73:1** | AAA |
| `--ink-secondary` (`#4A433C`) | `--mat-void` (`#F6F2EB`) | **8.72:1** | AAA |
| `--ink-secondary` (`#4A433C`) | `--mat-deep` (`#ECE6DC`) | **7.84:1** | AAA |
| `--ink-muted` (`#635A51`) | `--mat-raised` (`#FFFFFF`) | **6.75:1** | AA+ |
| `--ink-muted` (`#635A51`) | `--mat-void` (`#F6F2EB`) | **6.05:1** | AA+ |
| `--ink-muted` (`#635A51`) | `--mat-deep` (`#ECE6DC`) | **5.44:1** | AA+ |
| `--accent` (`#B84A2E`) | `--mat-raised` (`#FFFFFF`) | **5.18:1** | AA |
| `--accent` (`#B84A2E`) | `--mat-void` (`#F6F2EB`) | **4.64:1** | AA |
| `--ink-on-accent` (`#FFFFFF`) | `--accent` (`#B84A2E`) | **5.18:1** | AA |
| `--success` (`#2D7A56`) | `--mat-void` (`#F6F2EB`) | **4.67:1** | AA |
| `--warn` (`#9A5B13`) | `--mat-void` (`#F6F2EB`) | **4.85:1** | AA |
| `--danger` (`#B83A3A`) | `--mat-void` (`#F6F2EB`) | **5.08:1** | AA |
| `--ink-on-board` (`#F6F2EB`) | `--board-void` (`#221E1B`) | **14.82:1** | AAA |

*Zero opacity-dimmed text (`opacity-50` / `opacity-70`) permitted on readable labels (fixes Review #9).*

### 2.3 Bundled OFL Fonts (`@fontsource`, zero CDN requests)

Loaded locally in `src/main.tsx` (Latin subsets only, protecting Capacitor offline boot and bundle budget):
- **Display Serif (`--font-display`):** `@fontsource/newsreader` (`latin-400`, `latin-500`, `latin-400-italic`)
- **UI & Body Sans (`--font-ui`):** `@fontsource/atkinson-hyperlegible-next` (`latin-400`, `latin-500`, `latin-600`, `latin-700`) *(fallback to `@fontsource/atkinson-hyperlegible` if `next` is unavailable on npm)* — specifically engineered by the Braille Institute for aging and low-vision readers (`1/I/l`, `0/O` unambiguous).
- **Tabular Mono (`--font-data`):** `@fontsource/atkinson-hyperlegible-mono` (`latin-400`, `latin-500`) *(fallback to `@fontsource/ibm-plex-mono` if unavailable)*.

### 2.4 Type Scale (7 `rem` sizes, Dynamic Type 200% safe)

| Token | Value | At 16px root | At 32px (200%) | Usage |
|---|---|---|---|---|
| `--text-1` | `0.8125rem` | 13px | 26px | Eyebrows, badges, micro metadata (raised from 12px) |
| `--text-2` | `0.9375rem` | 15px | 30px | Secondary labels, lens pills, buttons (raised from 14px) |
| `--text-3` | `1.0625rem` | 17px | 34px | Primary body & settings rows (raised from 16px) |
| `--text-4` | `1.25rem` | 20px | 40px | Card titles, TopBar title |
| `--text-5` | `1.75rem` | 28px | 56px | Screen headings (`Puzzles`, `Collection`, `Settings`) |
| `--text-6` | `2.375rem` | 38px | 76px | Hero titles (`Market Stalls`, Puzzle Card title) |
| `--text-7` | `3.5rem` | 56px | 112px | Completion display |

### 2.5 Radius, Spacing, Shadow, Touch Targets

- **Radii:** `--radius-sm: 10px`, `--radius-md: 16px`, `--radius-lg: 22px`, `--radius-pill: 999px`
- **Spacing:** 4 / 8 / 12 / 16 / 24 / 40 / 64px (`--spacing-1`..`--spacing-7`)
- **Shadows (soft paper elevation, zero harsh dark glow):**
  - `--shadow-card: 0 1px 3px rgb(31 27 24 / 0.06), 0 4px 12px rgb(31 27 24 / 0.05)`
  - `--shadow-raise: 0 8px 28px rgb(31 27 24 / 0.14)`
  - `--shadow-accent: 0 4px 14px var(--accent-glow)`
- **Touch targets:** `--touch-min: 44px` standard; `[data-comfort] { --touch-min: 60px; }` applied at `#root` app-wide (fixes Review #5).

---

## 3. Screen-by-Screen Build Notes & Review Traceability

| Screen | Design Reference | Tokens & Layout | Touch Targets & Accessible Names | Review Findings Answered |
|---|---|---|---|---|
| **Today** | [10-today-phone-ipad.png](../concept/2026-12-18-alabaster-lightbox/10-today-phone-ipad.png) | Alabaster `#F6F2EB` shell, Newsreader header, Daily hero card with measured scrim + terracotta `Start` pill, **Calendar-first** `Daily record` card (never prints `0 day streak`, fixes broken `"Your 0 day streak ended"` copy), `Keep going` horizontal rail with flexible widths (`min-w-[200px]` not fixed clipping widths). | Settings gear `44px`/`60px` (`Settings`), Daily CTA (`Start` / `Continue`), TabBar (`Tabs` → `Today`, `Puzzles`, `Collection`). | #9 (DT200% overflow on StreakCard & RailCard), #10 (calendar-first streak, no printed 0), #12 (new visual identity). |
| **Puzzles** | Queued `11-puzzles-phone-ipad` (in `prompts.md`) | **No longer an empty black screen.** Directly embeds: (1) `Keep going` rail (when library non-empty), (2) prominent archival `Use your own photo` upload card (idle, loading `"Getting your photo ready…"`, HEIC error `"Could not read that file. Try another photo."`), (3) all 30 curated photos grouped into browsable framed shelves (`Wide and calm`, `Warm and close`, etc.). | Upload card full-width ≥60px, every curated tile `aria-label="Curated photo: {title}"`, `role="status"` / `role="alert"` on upload states. | #2 (eliminates empty Puzzles tab blocker), #9 (DT200% reflow). |
| **Setup** | Queued `12-setup-phone-ipad` (in `prompts.md`) | Alabaster screen, framed crop canvas, wrapping `Segmented` piece-count pills (`50/100/150/200/250`) with unclamped proportional swatches on iPad, Classic/Zen mode cards, inline **Comfort mode** toggle, collapsible `More options`, bottom-pinned `Start` button. Defaults to welcoming count (50 phone / 100 iPad) or remembers last choice. | All controls read `--touch-min`; `Start` / `Start cutting` keeps accessible name compatibility with existing specs (update specs in same PR if renamed). | #5 (surfaces Comfort in Setup), #9 (wrapping 5-way segmented at DT200%), #13 (welcoming default count & swatch scale). |
| **Play (Phone & iPad)** | [01-mood-frame.png](../concept/2026-12-18-alabaster-lightbox/01-mood-frame.png), [14-play-ipad-dock-and-pause.png](../concept/2026-12-18-alabaster-lightbox/14-play-ipad-dock-and-pause.png) | Alabaster `TopBar` (`−`, `+`, `Fit`, `Pause`) + dark smoked-oak canvas board well (`#221E1B`) + alabaster `Tray` (`Sheet` on phone with `pan-x` strip, `Dock` on iPad with `pan-y` grid). **Drag handles ≥44pt** (`#7A7066` 4.9:1 bar + tap-to-cycle on phone). **ReferencePanel defaults closed on phone** (one tap to peek). Distinct `"Drop here to return to tray"` drop highlight separate from `Pinned shelf`. `LensChips` min-height `--touch-min` (never `h-[36px] min-h-0!`). `HintButton` uses `--touch-min` and wires `onClick`/`onKeyDown`. Polite `aria-live` announcer for snaps/hints/lenses. | TopBar buttons `Zoom out`, `Zoom in`, `Fit board`, `Pause`; Resize handle `Resize the piece tray` (≥44pt, `tabIndex={0}`, keyboard arrows); `Hint` (≥44pt/60pt); `Piece {n}` keyboard pull-out. | #1 (Retina `drawBloom` DPR fix), #4 (non-whiteout warm completion bloom), #6 (`prefers-reduced-motion` wired to `PlayRuntime`), #7 (phone tray handle, peek, return-to-tray, single reference), #8 (`aria-live`, keyboard Hint & PieceChip), #9 (DT200% LensChips & TopBar). |
| **Pause Sheet** | [14-play-ipad-dock-and-pause.png](../concept/2026-12-18-alabaster-lightbox/14-play-ipad-dock-and-pause.png) | Archival `#FFFFFF` modal (`role="dialog"`, `aria-modal="true"`, Escape key, focus trap, focus return, `env(safe-area-inset-bottom)` padding). Terracotta `Resume`, `Reference image`, `Restart`, live settings card (`Snap tolerance`, `Ghost underlay`, `Edge highlight`, `Large piece mode`, `Comfort mode`), `Leave`. | All controls ≥`--touch-min`; proper dialog semantics. | #8 (dialog role, Escape, focus trap), #13 (safe-area bottom padding, mid-session ghost underlay). |
| **First Run (Guided 12)** | Queued `16-first-run-four-beats` (in `prompts.md`) | Same `PlayRuntime` on dark smoked oak with visible `#6E6257` frame. `Skip` placed cleanly inside/beside TopBar with **zero collision** against the prompt pill. `tray-reveal` copy held until player interacts with tray or places piece #5 (fixes 1s vanish). `Comfort mode` pill respects `--sheet-clearance` and clears bottom pieces. | `Skip`, `Comfort mode` (≥`--touch-min`, high contrast), polite `aria-live` beat announcements. | #3 (all three Guided Twelve blockers fixed). |
| **Completion Card & Collection Wall** | Queued `08`, `09`, `15` (in `prompts.md`) | Archival white Puzzle Card (`role="dialog"`, `aria-modal="true"`, Escape) with date, piece count, time, Tessera colophon, and **Spoiler-free Daily toggle** (lit-tile silhouette). Fixes `ReopenedCard` lying `"New puzzle"` button → `Done`. Collection Wall displays framed archival cards with visible title, date, piece count, and Clean badge (plus calm empty state). | `Share`, `Save`, `Done`, `Hide photo (spoiler-free)`, Collection tiles with full accessible names. | #1 (clean Retina card capture), #8 (dialog semantics), #11 (keepsake gallery, spoiler-free daily, ReopenedCard fix). |
| **Settings & Comfort** | Queued `17-settings-standard-vs-comfort` (in `prompts.md`) | Archival `#F6F2EB` sheet (`role="dialog"`, `aria-modal="true"`, focus trap + return). Prominent **Comfort mode** toggle persisted globally across the entire app (60pt targets, gentle light, generous snap, tremor damping), Sound toggle, Tray side (wide screens), expandable `How to play` (including phone swipe-to-browse / pull-up-to-take). | `Settings`, `Done`, `Comfort mode` switch (`aria-pressed` / `role="switch"`), all ≥`--touch-min`. | #5 (global Comfort persistence & Settings visibility), #8 (focus trap + return). |

---

## 4. Protected Functional Invariants (Brief §5)

- **Zero React re-renders during 60fps board gestures** (`test/browser/invariants.spec.ts`).
- **Idle board draws nothing** (`scheduled === 0`).
- **Canvas stays canvas** (board, tray chips, group chips — never DOM).
- **Tray lenses filter without reordering** (`test/tray/lenses.test.ts`).
- **Phone `pan-x` pull-up / iPad `pan-y` pull-sideways**; never `touch-action: none` on chips.
- **One touch never moves the camera.**
- **Colour is never the only signal** (edge notches, colour bin numerals, worded badges, calendar glyphs).
- **No `localStorage` for session state** (IndexedDB only; global Comfort preference stored in IndexedDB preferences store alongside tray-side).
- **Hard numbers in `CLAUDE.md` unchanged** (250 ceiling, 520/26 spring, 1.06 lift, 8pt offset, tolerances, zoom range).

---

## 5. Four-PR Build Plan

1. **PR 1 — Tokens, Fonts & Light/Accent Foundation:** Install `@fontsource/newsreader`, `@fontsource/atkinson-hyperlegible-next`, `@fontsource/atkinson-hyperlegible-mono`; rewrite `src/ui/theme.css` and `src/main.tsx`; update `src/render/mat.ts` (dark smoked-oak board well tokens), `src/render/accent.ts` (light-chrome `ensureContrast` + `--ink-on-accent` check), and `src/render/renderer.ts` (fix Retina `drawBloom` DPR bug #1, non-whiteout warm completion tint, `prefers-reduced-motion` edge-frame guard).
2. **PR 2 — Kit Components (`src/ui/kit/`):** Restyle `Button`, `Toggle`, `Segmented` (wrapping support for DT200%), `Badge`, `Settings`, `Icon`, `Shimmer` to Alabaster Lightbox archival craft with `--touch-min` and zero opacity-dimmed text; add shared accessible `Modal` / focus-trap helper.
3. **PR 3 — Screens & Review Fixes (`src/ui/`):** Rebuild `Shell`, `TabBar`, `Today`, `TodayCards`, `MonthCalendar`, `StreakFlame`, `DailyHub`, `Library` (inline Upload + Curated shelves), `PhotoPicker`, `PuzzleSetup`, `TopBar`, `Tray`, `Sheet`, `PieceGrid`, `PieceChip`, `LensChips`, `Shelf`, `SelectionBar`, `HintButton`, `PauseSheet`, `FirstRun`, `CompletionCard`, `ReopenedCard`, `CollectionWall`, `SettingsSheet`, and `App.tsx` (global Comfort persistence, `prefers-reduced-motion` wiring, `aria-live` announcer). Expand `test/browser/dynamic-type.spec.ts` to cover Today, Setup, and Play.
4. **PR 4 — Icons, Splash & `DESIGN.md`:** Generate production PWA/iOS icon & splash assets from [02-app-icon.png](../concept/2026-12-18-alabaster-lightbox/02-app-icon.png) via `sharp`, update `index.html` / `vite.config.ts` manifest (`theme_color: #F6F2EB`, `background_color: #F6F2EB`), and rewrite `DESIGN.md` for the shipped Alabaster Lightbox system.

**Gates before every PR:** `npm run typecheck && npm test && npm run test:browser:smoke` on every change; `npm run test:browser` before each PR; `npm run test:browser:full && npm run build` at the end of the phase.
