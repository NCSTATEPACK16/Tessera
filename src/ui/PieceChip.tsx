/**
 * One tray cell (§12's "piece chip").
 *
 * The bitmap is drawn onto a small `<canvas>` rather than converted to a blob
 * URL, and with `drawImage` rather than `transferFromImageBitmap` — the latter
 * *consumes* the `ImageBitmap`, and that same bitmap is what the renderer draws
 * the piece from on the mat. One `transferFromImageBitmap` here and the piece
 * vanishes from the board the moment it is dragged out.
 *
 * Only the chips actually on screen exist, so the canvas count stays in the
 * dozens rather than the hundreds. See `PieceGrid`.
 *
 * Edge pieces get a corner notch glyph as well as a tint: §06 is explicit that
 * colour is never the only signal.
 */

import { useEffect, useRef } from 'react';
import type { PieceId } from '@/cut/types';
import { CHIP_INSET } from '@/play/handoff';

export interface PieceChipProps {
  pieceId: PieceId;
  bitmap: ImageBitmap | null;
  size: number;
  isEdge: boolean;
  /** On the mat rather than in the tray: shown by the Recent lens only. */
  onMat: boolean;
  onPointerDown: (pieceId: PieceId, event: React.PointerEvent) => void;
  onActivate: (pieceId: PieceId) => void;
  /** Optional keyboard pull-out (Enter / Space) so pieces are reachable without pointer drag (Review #8). */
  onKeyboardPullOut?: ((pieceId: PieceId) => void) | undefined;
  /** 1-based selection order, or 0. Rendered as a numeral — never colour alone. */
  badge?: number;
  pinned?: boolean;
  selecting?: boolean;
  /**
   * Modernize §5: this chip's piece was just dropped on the tray. It fades in
   * at once — once, on mount, never idle.
   */
  arriving?: boolean;
  /** The axis the chip's list scrolls on — the one `touch-action` cedes. */
  scrollAxis?: 'x' | 'y';
}

export function PieceChip({
  pieceId,
  bitmap,
  size,
  isEdge,
  onMat,
  onPointerDown,
  onActivate,
  onKeyboardPullOut,
  badge = 0,
  pinned,
  selecting,
  arriving = false,
  scrollAxis = 'y',
}: PieceChipProps): React.ReactElement {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element || !bitmap) return;

    const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
    element.width = Math.floor(size * ratio);
    element.height = Math.floor(size * ratio);

    const ctx = element.getContext('2d');
    if (!ctx) return;

    // Fit the piece inside the cell with a little air, preserving its aspect —
    // a squashed thumbnail is unrecognisable against the piece on the mat, and
    // recognising it is the entire job of this element.
    const inset = size * CHIP_INSET * ratio;
    const box = size * ratio - inset * 2;
    const scale = Math.min(box / bitmap.width, box / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;

    ctx.clearRect(0, 0, element.width, element.height);
    // One shared soft paper shadow, drawn once here at mount (ruling R4) — the
    // chip has no frame, so the shadow is what lifts the silhouette off the
    // alabaster felt. Baked into the pixels rather than a CSS filter, which
    // would be re-run on every scroll frame for every mounted chip.
    ctx.shadowColor = 'rgb(31 27 24 / 0.24)';
    ctx.shadowBlur = 5 * ratio;
    ctx.shadowOffsetY = 2 * ratio;
    ctx.drawImage(bitmap, (size * ratio - w) / 2, (size * ratio - h) / 2, w, h);
  }, [bitmap, size]);

  return (
    <button
      type="button"
      // The Recent lens shows pieces already on the mat. Dragging one of those
      // from here would be a second copy of a piece that already exists, so the
      // chip locates it instead — the frustration it fixes is "where did it go",
      // not "I cannot reach it".
      aria-label={
        onMat
          ? `Find piece ${pieceId} on the mat`
          : badge
            ? `Piece ${pieceId}, selected ${badge}`
            : `Piece ${pieceId}`
      }
      aria-pressed={selecting ? badge > 0 : undefined}
      onPointerDown={(event) => {
        if (onMat) return;
        onPointerDown(pieceId, event);
      }}
      onClick={() => {
        if (selecting) {
          if (!onMat) onActivate(pieceId);
        } else if (onMat) {
          onActivate(pieceId);
        } else if (pinned) {
          onActivate(pieceId);
        }
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        if (!onMat && !selecting && !pinned && onKeyboardPullOut) {
          event.preventDefault();
          onKeyboardPullOut(pieceId);
        }
      }}
      // `pan-y` (or `pan-x` in the phone strip), never `none`. `none` does not lose a race with native scrolling
      // — it disables it, so no `pointercancel` ever fires and the handler in
      // `useTrayDrag` never runs. Chips are 56px on an 8px gap, which left the
      // scroll container reachable only through the gutters: on a phone the tray
      // could not be scrolled by touch at all. The vertical axis belongs to the
      // browser; `TrayDrag` commits to a drag on horizontal movement.
      //
      // `userSelect`/`WebkitTouchCallout` off: without it, the 450ms select-mode
      // hold races iOS's own text-selection callout, which wins often enough
      // that a real hold shows the copy/select magnifier over the chip instead
      // of entering select mode. Found on an iPhone 15 Pro Max — never
      // reproduced in Chromium, which has no callout to race.
      style={{
        width: size,
        height: size,
        touchAction: scrollAxis === 'x' ? 'pan-x' : 'pan-y',
        WebkitUserSelect: 'none',
        userSelect: 'none',
        WebkitTouchCallout: 'none',
        ...(arriving
          ? { animation: 'chip-in var(--duration-fast) var(--ease-standard) both' }
          : {}),
      }}
      // No frame and no fill: the piece on the felt (modernize §5). `chip` is
      // the press scale, pure CSS (`theme.css`), never React state. Selected
      // is a ring; the numeral badge below is what it reads on.
      className={[
        'relative flex items-center justify-center rounded-[10px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]',
        onMat ? '' : 'chip',
        badge > 0 ? 'ring-2 ring-[var(--accent)]' : '',
      ].join(' ')}
    >
      <canvas
        ref={canvas}
        style={{ width: size, height: size }}
        className={`pointer-events-none ${onMat ? 'opacity-50' : ''}`}
      />

      {isEdge && (
        // The notch glyph. Never the tint alone (§06).
        <span
          aria-hidden
          className="pointer-events-none absolute left-[3px] top-[3px] h-[9px] w-[9px] border-l-2 border-t-2 border-[var(--accent)]"
        />
      )}
      {/* No pinned glyph: a pinned chip leaves every lens and appears only on
          the shelf, whose "Pinned" label and pin icon are the signal — a glyph
          on each chip there would say it a second time (modernize §5). */}
      {badge > 0 && (
        // §06's numbered order badge. The numeral is the signal; the ring is
        // decoration, because colour is never the only signal.
        <span className="pointer-events-none absolute right-[2px] top-[2px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-[var(--accent)] px-[3px] font-data text-1 text-[var(--ink-on-accent)]">
          {badge}
        </span>
      )}
      {onMat && (
        <span className="pointer-events-none absolute bottom-[2px] right-[4px] rounded-[4px] border border-[var(--edge-hair)] bg-[var(--mat-raised)] px-[4px] text-1 text-[var(--ink-muted)]">
          mat
        </span>
      )}
    </button>
  );
}
