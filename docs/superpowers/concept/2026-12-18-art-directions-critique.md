# Job 2a — Three Gemini Art Directions & Critique

*Driven by [2026-12-18-adversarial-review-2.md](../research/2026-12-18-adversarial-review-2.md) and the audience profile (35–65, evening wind-down on iPad/iPhone, relaxing, sometimes poor eyesight, no pressure).*

## The Three Directions

| | Direction 1: **Warm Walnut & Gallery Light** | Direction 2: **Alabaster Lightbox & Smoked Oak** | Direction 3: **Botanical Slate & Porcelain Lamp** |
|---|---|---|---|
| **Folder** | `2026-12-18-warm-walnut/` | `2026-12-18-alabaster-lightbox/` | `2026-12-18-botanical-slate/` |
| **Material & Mood** | Roasted walnut & espresso-linen bookbinder's table under a warm brass gallery picture light | Sunlit archival cotton-rag paper & travertine studio framing a dark smoked-oak recessed board well | Deep mineral-pine stoneware & woven eucalyptus felt lit by a soft backlit porcelain table lamp |
| **Core Palette** | `#1A1410` void · `#251D17` felt · `#30261F` walnut · `#F5EFE6` ink · `#E8B968` gallery accent | `#F6F2EB` alabaster · `#FFFFFF` card · `#221E1B` smoked-oak well · `#1F1B18` ink · `#B84A2E` terracotta | `#111917` pine void · `#182320` felt · `#21302C` ceramic · `#F2F4F0` ink · `#7ECBA6` celadon · `#EBD9A8` lamp glow |
| **OFL Type Stack** | `Fraunces` (display) · `Plus Jakarta Sans` (UI) · `DM Mono` (data) | `Newsreader` (display) · `Atkinson Hyperlegible Next` (UI) · `Atkinson Hyperlegible Mono` (data) | `Lora` (display) · `Lexend` (UI) · `Space Mono` (data) |
| **Assets** | [01-mood-frame.png](2026-12-18-warm-walnut/01-mood-frame.png) · [02-app-icon.png](2026-12-18-warm-walnut/02-app-icon.png) · [03-palette-sheet.png](2026-12-18-warm-walnut/03-palette-sheet.png) · [04-type-specimen.png](2026-12-18-warm-walnut/04-type-specimen.png) · [prompts.md](2026-12-18-warm-walnut/prompts.md) | [01-mood-frame.png](2026-12-18-alabaster-lightbox/01-mood-frame.png) · [02-app-icon.png](2026-12-18-alabaster-lightbox/02-app-icon.png) · [03-palette-sheet.png](2026-12-18-alabaster-lightbox/03-palette-sheet.png) · [04-type-specimen.png](2026-12-18-alabaster-lightbox/04-type-specimen.png) · [prompts.md](2026-12-18-alabaster-lightbox/prompts.md) | [01-mood-frame.png](2026-12-18-botanical-slate/01-mood-frame.png) · [02-app-icon.png](2026-12-18-botanical-slate/02-app-icon.png) · [03-palette-sheet.png](2026-12-18-botanical-slate/03-palette-sheet.png) · [04-type-specimen.png](2026-12-18-botanical-slate/04-type-specimen.png) · [prompts.md](2026-12-18-botanical-slate/prompts.md) |

---

## Critique Against Review Findings & Audience (1–5 scale)

| Criterion | 1. Warm Walnut & Gallery Light | 2. Alabaster Lightbox & Smoked Oak | 3. Botanical Slate & Porcelain Lamp |
|---|---|---|---|
| **Readability for older eyes** | **4 / 5** — `Plus Jakarta Sans` has generous x-height and open apertures; `#F5EFE6` on `#30261F` is ~12.8:1. Restful in dim rooms, though light-on-dark text can still halate slightly for astigmatic readers. | **5 / 5** — `Atkinson Hyperlegible Next` (Braille Institute) + `#1F1B18` on `#F6F2EB` (15.8:1) eliminates halation and character confusion (`1/I/l`, `0/O`). Unbeatable in daytime/lamp-lit rooms; warm paper avoids harsh `#FFFFFF` glare. | **4.5 / 5** — `Lexend` was engineered to reduce visual crowding; `#F2F4F0` on `#21302C` is ~12.5:1. Gentle on tired evening eyes with zero glare in a dark room. |
| **Expresses the light thesis** | **5 / 5** — Warm golden gallery-lamp bloom over deep espresso-walnut felt makes every placed piece feel lit from within. Zero risk of clinical white flash. | **4 / 5** — The dark smoked-oak recessed well (`#221E1B`) preserves the board's dark-to-light progression cleanly, though the bright outer alabaster surround softens the room-darkening drama compared to a full dark table. | **5 / 5** — Warm `#EBD9A8` porcelain-lamp edge radiance over deep pine-slate (`#182320`) creates unmistakable luminous warmth without clipping bright snow/sky photos to white. |
| **Photo still owns the colour** | **4 / 5** — Espresso-walnut is warm and low-chroma, though its brown undertone subtly warms cool snow/alpine photos. Per-photo accent extraction (`ensureContrast`) works cleanly on `#30261F`. | **5 / 5** — Warm archival alabaster + charcoal ink is a true museum mat: every photo (spices, foxes, Banff, snow) owns 100% of the colour. `ensureContrast` simply checks dark-side contrast against `#FFFFFF`/`#F6F2EB`. | **4.5 / 5** — Deep low-chroma mineral pine recedes behind both warm (autumn, spices) and cool (lakes, snow) photos; `ensureContrast` works identically to today's dark-surface pass. |
| **Differs from the 4 competitors** | **4 / 5** — Far more refined than Magic Jigsaw/Easybrain/Epic/Jigsawscapes' blue casino UI or cartoon wood, though dark wood still nods to classic puzzle tables. | **5 / 5** — Looks like nothing else in the jigsaw category. Reads as a MoMA/Kinfolk archival print studio rather than a mobile game. | **5 / 5** — Zero competitors use deep mineral stoneware + backlit porcelain light + `Lexend`/`Lora`. Completely distinct from both competitors and Tessera's old cold-slate UI. |
| **Buildable in CSS + canvas** | **5 / 5** — Pure CSS custom properties, subtle CSS noise/grain, `@fontsource/fraunces` + `@fontsource/plus-jakarta-sans` + `@fontsource/dm-mono`, and a warm light-tint token read by `Renderer`. | **5 / 5** — Clean CSS tokens, recessed board mat border on canvas, `@fontsource/newsreader` + `@fontsource/atkinson-hyperlegible-next` + `@fontsource/atkinson-hyperlegible-mono`, and light-mode `ensureContrast` target. | **5 / 5** — Direct 1:1 CSS token mapping, `@fontsource/lora` + `@fontsource/lexend` + `@fontsource/space-mono`, and warm porcelain light-tint token read by `Renderer`. |
| **Total** | **22 / 25** | **24 / 25** | **24 / 25** |

---

## Recommendation

**Recommend Direction 2: Alabaster Lightbox & Smoked Oak** — with **Direction 3: Botanical Slate & Porcelain Lamp** as a close runner-up if you strongly prefer a dark evening-room shell.

**Why Direction 2 wins:**
1. **Unmistakably category-of-one:** Every major jigsaw app is either bright royal-blue casino chrome or generic dark mode. Alabaster archival paper framing a dark smoked-oak board well looks like a physical museum object the instant you open it.
2. **Best-in-class for older eyes:** Pairing `Atkinson Hyperlegible Next` with 15.8:1 dark-ink-on-warm-paper eliminates dark-mode astigmatism halation across Today, Puzzles, Setup, Settings, and the Collection Wall—while keeping the recessed board mat dark (`#221E1B`) so the **light thesis** still shines during play.
3. **Solves Review Findings #2, #9, #11, and #12 at once:** The Puzzles catalog, Collection Wall keepsake gallery, and Puzzle Card look extraordinary on archival paper.

*If your primary mental picture of Tessera is a dark-room couch iPad experience at 10pm with zero bright surround, pick **Direction 3 (Botanical Slate & Porcelain Lamp)** — it ties at 24/25 and gives the strongest full-screen light-thesis drama.*

**Owner's Pick (2026-12-18):** **Direction 2 — Alabaster Lightbox & Smoked Oak** (`2026-12-18-alabaster-lightbox`). Proceeding to full concept art & functional screen designs (§3b).
