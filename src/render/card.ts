/**
 * The Puzzle Card (§11 wireframe 05, §15's attribution requirement).
 *
 * The image is the *completed board canvas*, not the source photo.
 * `captureThumbnail` already performs exactly this capture for library cards,
 * and §11 says "the photo, fully lit" — the lit assembled board is that,
 * seams and all. Composing from the source would print a stock image instead
 * of the thing the player just made.
 *
 * The spoiler-free variant (rebuild spec, Review #11) replaces the board with a
 * lit-tile silhouette in the same box, so a daily can be shared without
 * showing friends the answer. It is what Share and Save send when the player
 * hides the photo — hiding it on screen alone would spoil the daily anyway.
 *
 * Canvas work, judged by hand. Every position comes from `layoutCard`, which
 * is tested; this file only draws.
 */
import { layoutCard, type CardMeta } from '@/play/card';

const CARD_WIDTH = 1200;

// Alabaster Lightbox (`theme.css`), as literals: an OffscreenCanvas cannot
// read CSS custom properties. Keep these in step with the tokens.
const CARD_SURFACE = '#FFFFFF'; // --mat-raised: the archival white card
const BOARD_VOID = '#221E1B'; // --board-void: the smoked-oak well
const BOARD_EDGE = '#6E6257'; // --board-edge
const LIGHT_TINT = '#FFF6E5'; // --light-tint
const INK_PRIMARY = '#1F1B18'; // --ink-primary
const INK_MUTED = '#635A51'; // --ink-muted
const EDGE_HAIR = '#D6CEC2'; // --edge-hair

// The bundled `@fontsource` families (`main.tsx`). Never a CDN font.
const FONT_DISPLAY = '"Newsreader", Georgia, serif';
const FONT_UI = '"Atkinson Hyperlegible Next", system-ui, sans-serif';
const FONT_DATA = '"Atkinson Hyperlegible Mono", ui-monospace, monospace';

/** The spoiler-free card's silhouette box keeps a 4:3 photo's proportions. */
const SPOILER_ASPECT = 4 / 3;

export async function composeCard(
  board: HTMLCanvasElement | OffscreenCanvas,
  meta: CardMeta,
  targetWidth: number = CARD_WIDTH,
): Promise<Blob> {
  return draw(board.width / board.height, meta, targetWidth, (ctx, box) => {
    ctx.drawImage(board, box.x, box.y, box.w, box.h);
  });
}

/** The same card with the photo replaced by a lit-tile silhouette. */
export async function composeSpoilerCard(
  meta: CardMeta,
  targetWidth: number = CARD_WIDTH,
): Promise<Blob> {
  return draw(SPOILER_ASPECT, meta, targetWidth, drawSilhouette);
}

type Box = { x: number; y: number; w: number; h: number };

async function draw(
  aspect: number,
  meta: CardMeta,
  targetWidth: number,
  paintPhoto: (ctx: OffscreenCanvasRenderingContext2D, box: Box) => void,
): Promise<Blob> {
  const layout = layoutCard(aspect, meta, targetWidth);
  const canvas = new OffscreenCanvas(layout.width, layout.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('composeCard: 2d context unavailable');

  ctx.fillStyle = CARD_SURFACE;
  ctx.fillRect(0, 0, layout.width, layout.height);

  paintPhoto(ctx, layout.photo);
  // A hairline frame, so the photo sits *on* the card rather than bleeding into it.
  ctx.strokeStyle = EDGE_HAIR;
  ctx.lineWidth = 2;
  ctx.strokeRect(layout.photo.x, layout.photo.y, layout.photo.w, layout.photo.h);

  ctx.textBaseline = 'top';
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = `${layout.title.size}px ${FONT_DISPLAY}`;
  ctx.fillText(layout.title.text, layout.title.x, layout.title.y);

  ctx.fillStyle = INK_MUTED;
  ctx.font = `italic ${layout.colophon.size}px ${FONT_DISPLAY}`;
  ctx.fillText(layout.colophon.text, layout.colophon.x, layout.colophon.y);

  // Dates, times and counts in tabular mono, so nothing shifts width.
  for (const stat of layout.stats) {
    ctx.fillStyle = INK_MUTED;
    ctx.font = `${stat.size}px ${FONT_DATA}`;
    ctx.fillText(stat.text, stat.x, stat.y);
  }

  if (layout.badge) {
    // A clean run is a badge *and* a word — colour is never the only signal.
    ctx.strokeStyle = INK_MUTED;
    ctx.lineWidth = 1;
    ctx.strokeRect(layout.badge.x, layout.badge.y, layout.badge.w, layout.badge.h);
    ctx.fillStyle = INK_PRIMARY;
    ctx.font = `16px ${FONT_UI}`;
    ctx.fillText('clean run', layout.badge.x + 12, layout.badge.y + 8);
  }

  if (layout.attribution) {
    // §15: "surfaced quietly on the completion card."
    ctx.fillStyle = INK_MUTED;
    ctx.font = `${layout.attribution.size}px ${FONT_UI}`;
    ctx.fillText(layout.attribution.text, layout.attribution.x, layout.attribution.y);
  }

  return canvas.convertToBlob({ type: 'image/png' });
}

/** A 6 × 4 field of softly lit tiles on the smoked-oak well — the finish, not the photo. */
function drawSilhouette(ctx: OffscreenCanvasRenderingContext2D, box: Box): void {
  ctx.fillStyle = BOARD_VOID;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.strokeStyle = BOARD_EDGE;
  ctx.lineWidth = 2;
  ctx.strokeRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2);

  const cols = 6;
  const rows = 4;
  const inset = box.w * 0.06;
  const gap = box.w * 0.012;
  const cellW = (box.w - 2 * inset - (cols - 1) * gap) / cols;
  const cellH = (box.h - 2 * inset - (rows - 1) * gap) / rows;
  ctx.fillStyle = LIGHT_TINT;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      // Deterministic, gently uneven light — a lit board, not a flat block.
      ctx.globalAlpha = 0.5 + ((col * 3 + row * 5) % 7) * 0.06;
      const x = box.x + inset + col * (cellW + gap);
      const y = box.y + inset + row * (cellH + gap);
      ctx.beginPath();
      ctx.roundRect(x, y, cellW, cellH, Math.min(cellW, cellH) * 0.12);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
