---
name: Tessera
description: A photo jigsaw where progress is literally light.
colors:
  mat-void: "#F6F2EB"
  mat-deep: "#ECE6DC"
  mat-felt: "#EFEAE1"
  mat-raised: "#FFFFFF"
  edge-hair: "#D6CEC2"
  edge-hair-light: "#BFB5A6"
  handle-bar: "#7A7066"
  board-void: "#221E1B"
  board-felt: "#2A2420"
  board-edge: "#786B5F"
  light-tint: "#FFF6E5"
  ink-primary: "#1F1B18"
  ink-secondary: "#4A433C"
  ink-muted: "#635A51"
  ink-on-accent: "#FFFFFF"
  ink-on-board: "#F6F2EB"
  success: "#2D7A56"
  warn: "#9A5B13"
  danger: "#B83A3A"
  accent-fallback: "#B84A2E"
typography:
  display:
    fontFamily: "Newsreader, Georgia, serif"
    fontWeight: 400
  ui:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontWeight: 500
  data:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
  eyebrow:
    fontFamily: "Atkinson Hyperlegible Mono, ui-monospace, monospace"
    fontSize: "0.8125rem"
    letterSpacing: "0.1em"
rounded:
  sm: "10px"
  md: "16px"
  lg: "22px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "40px"
  "7": "64px"
components:
  button-primary:
    backgroundColor: "{colors.accent-fallback}"
    textColor: "{colors.ink-on-accent}"
    rounded: "{rounded.pill}"
    height: "44px"
  button-default:
    backgroundColor: "{colors.mat-raised}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.pill}"
    height: "44px"
  sheet:
    backgroundColor: "{colors.mat-raised}"
    rounded: "{rounded.lg}"
  board-well:
    backgroundColor: "{colors.board-void}"
    borderColor: "{colors.board-edge}"
---

> **The design doc wins; this is a summary of what shipped.** `docs/Tessera Design Doc.dc.html`
> holds the locked behaviour, `docs/superpowers/specs/2026-12-18-gemini-rebuild-design.md` the
> approved Alabaster Lightbox visual spec, and `src/ui/theme.css` is the one implementation of the
> tokens. When this file disagrees with `theme.css`, this file is wrong. Product context is in
> `PRODUCT.md`.

## Overview

**Alabaster Lightbox & Smoked Oak.** A warm, light archival shell (linen paper, white cards, umber
ink) around one dark element: the board well, a recessed smoked-oak surface where the photo lights
up piece by piece. The contrast is the thesis made physical: the chrome is a calm, readable room
for older eyes, and the only dark, luminous place on screen is where progress happens.

The photo still owns the colour. The session accent is extracted from the player's photo at
runtime (`--accent`, with `--accent-dim` / `--accent-glow` derived from it) and pushed through
`ensureContrast`, so `accent-fallback` (terracotta) only shows for an empty library or a failed
extraction. Light is drawn on the canvas, tinted `--light-tint`, and never in CSS.

Built in rebuild PRs 1–4 (Dec 2026) from the Gemini concept set in
`docs/superpowers/concept/2026-12-18-alabaster-lightbox/`; the two rejected directions and the
critique table sit beside it.

## Colors

- **Shell** (`mat-void` → `mat-raised`): linen void behind everything, `mat-deep` for pressed and
  disabled fills, `mat-felt` for the tray's chip bed, white `mat-raised` for cards, sheets and
  dialogs. `edge-hair` is every 1px separation; `edge-hair-light` the hover step.
- **Board well** (`board-void`, `board-felt`, `board-edge`): the dark surface the canvas draws on
  (`src/render/mat.ts`), the setup crop frame, and the spoiler-free card silhouette. Text on it is
  `ink-on-board`.
- **Ink**: primary for text, secondary for supporting copy, muted for counts, eyebrows and meta.
  No opacity-dimmed text anywhere: a label reads at full ink or uses a lighter token that is
  measured.
- **State** (`success` / `warn` / `danger`): **never the only signal.** A badge always carries its
  word, a danger button its label, an edge chip its notch glyph, a colour bin its numeral.

### Measured contrast (WCAG 2.1, recomputed for PR 4)

| Foreground | Background | Ratio |
|---|---|---|
| `ink-primary` | `mat-raised` / `mat-void` / `mat-deep` | 17.10 / 15.32 / 13.77 |
| `ink-secondary` | `mat-raised` / `mat-void` / `mat-deep` | 9.73 / 8.72 / 7.84 |
| `ink-muted` | `mat-raised` / `mat-void` / `mat-felt` / `mat-deep` | 6.75 / 6.05 / 5.63 / 5.44 |
| `accent-fallback` | `mat-raised` / `mat-void` | 5.18 / 4.64 |
| `ink-on-accent` | `accent-fallback` | 5.18 |
| `success` / `warn` / `danger` | `mat-void` | 4.67 / 4.85 / 5.08 |
| `ink-on-board` | `board-void` | 14.82 |
| `handle-bar` (non-text) | `mat-raised` | 4.84 |
| `board-edge` (non-text) | `board-void` | 3.20 |

`board-edge` shipped in PR 1 as `#6E6257`, which the spec listed as 3.2:1 but measures 2.79:1,
under the 3:1 non-text floor. PR 4 raised it to `#786B5F` on the same hue. A photo's accent is
not in this table because it is not a constant: `ensureContrast` checks and corrects it against
`mat-raised` and `ink-on-accent` per photo.

## Typography

All three families are OFL and bundled through `@fontsource` (`src/main.tsx`). Never a CDN font:
the Capacitor shell hangs on cross-origin stylesheets.

- **Display** (Newsreader 400/500, italic 400): screen titles, puzzle titles, the Puzzle Card,
  the streak numeral. Used with restraint.
- **UI** (Atkinson Hyperlegible Next 400–700): everything else, sentence case. Chosen for open
  apertures and unambiguous letterforms; the review found the old condensed face hard going for
  50–65-year-old eyes.
- **Data** (Atkinson Hyperlegible Mono, tabular): counts, times and dates. They must not shift
  width as they change.
- `.eyebrow`: mono, `--text-1`, uppercase, tracked 0.1em, `ink-muted`. Section labels only.

Seven sizes, in `rem` so Dynamic Type scales them: 13 / 15 / 17 / 20 / 28 / 38 / 56 px at a 16px
root. The floor is 13px for metadata and 15px for anything you tap. `test/browser/dynamic-type.spec.ts`
checks Today, Setup and Play at 200% for clipping.

## Layout

Phone portrait first, iPad landscape equally. Three tabs (Today · Puzzles · Collection). The tab
bar is hidden in setup, play, the first run and the card.

- **Today**: the daily hero with its Start/Continue pill, the calendar-first *Daily record* card
  (never a printed zero), and the Keep going rail.
- **Puzzles**: Keep going, the *Use your own photo* card (idle, busy, error), and the 30 curated
  photos on three shelves. It is never an empty screen.
- **Play**: alabaster top bar (zoom −, +, Fit, Pause) over the board well. The tray is an alabaster
  sheet on phone (sideways strip, `pan-x`, pull up to take a piece) and a dock on iPad (`pan-y`,
  pull sideways). Both handles are ≥ 44pt with a `handle-bar` grip, and the sheet's handle
  tap-cycles peek → half → full.

Touch floor `--touch-min` 44px, retargeted to 60px app-wide by `[data-comfort]`. Comfort mode is
one global preference stored in IndexedDB and offered in Settings, Setup, the pause sheet and the
first run. Every control reads that one variable.

## Elevation & Depth

Soft paper elevation, three shadows only:

- `--shadow-card`: the resting card, a hairline plus a short warm blur.
- `--shadow-raise`: sheets, dialogs and the hint button.
- `--shadow-accent`: the primary action, tinted from the live accent.

Shadows are warm umber (`rgb(31 27 24 / …)`), never black. No glassmorphism, no backdrop blur on
chrome over the board, and no gradient meshes. The board well reads as recessed through its
`board-edge` frame, not a shadow.

## Shapes

Radii 10 / 16 / 22 / pill: small for chips and inner photo frames, medium for cards, large for
sheets and dialogs, pill for every button, badge and lens chip.

## Components

Shared chrome lives in `src/ui/kit/`. Use it rather than hand-written class strings.

- `Button`: primary, default, outline, ghost and danger variants; md and lg sizes; press scales to
  0.96.
- `Toggle`: a switch visual that keeps `aria-pressed`.
- `Segmented`: wraps at Dynamic Type 200%, and takes per-option `disabled`.
- `Badge`: always glyph plus word.
- `SettingsGroup` / `SettingsRow`, `Icon`, `Shimmer`.
- `Modal`: `role="dialog"`, `aria-modal`, Escape, focus trap and return, and safe-area bottom
  padding. Used by Pause, Settings and the Puzzle Card.

The **Puzzle Card** PNG (`src/render/card.ts`) is the archival white card drawn on canvas with the
same palette and fonts as literals, because an OffscreenCanvas cannot read CSS variables. Keep
them in step. The spoiler-free daily variant swaps the board for a lit-tile silhouette, and it is
what Share and Save send when the photo is hidden.

## Icon & splash

One master: `docs/superpowers/concept/2026-12-18-alabaster-lightbox/02-app-icon.png` (1024², a
cream piece in a smoked-oak niche on linen). `node scripts/build-icons.mjs` derives every size from
it, then `npx capacitor-assets generate --ios` builds the iOS asset catalog. Never hand-edit the
outputs.

- PWA icons are palette-quantised (they are precached on install).
- The favicon crops to the niche, which stays legible at 32px.
- The maskable icon mirrors the linen outwards so the niche clears the safe circle.
- The splash is the rounded icon on `mat-void`, or on `board-void` for the dark variant.

`theme-color`, the manifest colours and Capacitor's `backgroundColor` are all `mat-void` `#F6F2EB`.
The web status bar is `default` (dark text). The iOS shell pins `UIUserInterfaceStyle` to Light,
because the chrome is light-only and white status-bar text would vanish against it.

## Do's and Don'ts

- **Do** use the standard easing `cubic-bezier(0.32, 0.72, 0, 1)` at 120 / 200 / 320ms for chrome.
- **Do** honour `prefers-reduced-motion`. `theme.css` covers CSS, and `PlayRuntime` follows the OS
  setting live for the snap spring and the light gain.
- **Do** announce discrete events (snaps, hints, lens counts, completion) through the polite
  `aria-live` region in `App.tsx`.
- **Don't** animate anything continuously in play chrome. An idle board draws nothing.
- **Don't** add CSS bloom or glow over the board. Light is the canvas's job, and an ordinary snap
  glints while only the finish blazes.
- **Don't** touch the board, tray chips or group chips. They are canvas.
- **Don't** ship a control with no feature behind it.
- **Don't** use colour as the only signal.
- **Don't** dim readable text with opacity.
