/**
 * The virtualised chip grid.
 *
 * 250 chips is 250 canvases if you let it be, and each one costs a backing
 * store; on the iPhone 12 the §03 memory budget is already carrying 36MB of
 * piece bitmaps. So only the rows in view exist, plus a couple either side, and
 * the scroll height is faked by a spacer.
 *
 * Written by hand rather than pulled in as a dependency because it is thirty
 * lines and a fixed-size grid is the easy case: every cell is the same height,
 * so the visible range is division, not measurement.
 *
 * Two axes. The iPad dock scrolls vertically, rows filled left to right. The
 * phone sheet is a **sideways strip** (`axis="x"`), columns filled top to
 * bottom: a horizontal swipe browses and a pull *up* takes the piece, which is
 * the direction a thumb reaches for a tray at the bottom of the screen. A
 * vertical grid there made every upward pull a scroll (see `tray-drag.ts`).
 * Both fills read the ids in canonical order, so neither ever reorders.
 *
 * **Scroll position is preserved across lens changes on purpose.** §06: turn a
 * filter off and every remaining piece is exactly where you left it.
 */

import { useEffect, useRef, useState } from 'react';
import type { PieceId } from '@/cut/types';
import { PieceChip } from './PieceChip';

/** Rows kept alive above and below the viewport, so a fast flick stays filled. */
const OVERSCAN = 2;

/** How long the strip's height must hold still before its rows are re-laid. */
const HEIGHT_SETTLE_MS = 160;

export interface PieceGridProps {
  ids: readonly PieceId[];
  cell: number;
  gap: number;
  bitmapOf: (id: PieceId) => ImageBitmap | null;
  isEdge: (id: PieceId) => boolean;
  isOnMat: (id: PieceId) => boolean;
  onChipPointerDown: (pieceId: PieceId, event: React.PointerEvent) => void;
  onLocate: (pieceId: PieceId) => void;
  /** Keyboard pull-out for a tray chip (Enter / Space, Review #8). */
  onKeyboardPullOut?: ((pieceId: PieceId) => void) | undefined;
  /** The tray is in select mode (§06): a tap toggles instead of locating. */
  selecting?: boolean;
  /** 1-based selection order for a piece, or 0. */
  badgeOf?: (id: PieceId) => number;
  /** A tap while `selecting`. */
  onChipClick?: (id: PieceId) => void;
  /** Step 5c: fired on every scroll, human-speed only — not a per-frame hook. */
  onScroll?: ((top: number) => void) | undefined;
  /** Step 5c: applied once, before the first virtualisation pass. */
  initialScrollTop?: number | undefined;
  /** Modernize §5: the piece that just went home — its chip arrives as the flight lands. */
  arriving?: PieceId | null;
  /** `'y'` scrolls vertically (the dock); `'x'` is the phone's sideways strip. */
  axis?: 'x' | 'y';
}

export function PieceGrid({
  ids,
  cell,
  gap,
  bitmapOf,
  isEdge,
  isOnMat,
  onChipPointerDown,
  onLocate,
  onKeyboardPullOut,
  selecting,
  badgeOf,
  onChipClick,
  onScroll,
  initialScrollTop,
  arriving = null,
  axis = 'y',
}: PieceGridProps): React.ReactElement {
  // One `onActivate` for both meanings a tap can have, decided here rather than
  // by a second callback on `PieceChip` — locate-on-mat and toggle-in-select-mode
  // never apply at the same time, so there is only ever one thing a tap does.
  const activate = selecting ? (onChipClick ?? ((): void => {})) : onLocate;

  const scroller = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState({ offset: 0, height: 0, width: 0 });
  const horizontal = axis === 'x';
  // Read inside the once-attached listener, so it must not be a stale closure.
  const horizontalRef = useRef(horizontal);
  horizontalRef.current = horizontal;

  // Held in a ref rather than in the effect's dependency array: the listener
  // is attached once for the life of the grid, and re-attaching it on every
  // render of the parent would be a scroll listener churning at chrome speed.
  const onScrollRef = useRef(onScroll);
  onScrollRef.current = onScroll;

  useEffect(() => {
    const element = scroller.current;
    if (!element) return;

    // The strip's row count follows its height, and the sheet changes that
    // height every frame while it is dragged. Re-laying every chip into a new
    // number of rows per frame is the grid re-rendering under the finger, so in
    // the strip a height change is taken only once it has held still — the
    // sheet has come to rest on a detent. Scroll and width apply at once.
    let settle = 0;
    let committedHeight = -1;
    const read = (): void => {
      const offset = horizontalRef.current ? element.scrollLeft : element.scrollTop;
      const height = element.clientHeight;
      const width = element.clientWidth;
      onScrollRef.current?.(offset);
      if (horizontalRef.current && committedHeight >= 0 && height !== committedHeight) {
        window.clearTimeout(settle);
        settle = window.setTimeout(() => {
          committedHeight = element.clientHeight;
          setMetrics({ offset: element.scrollLeft, height: committedHeight, width: element.clientWidth });
        }, HEIGHT_SETTLE_MS);
        setMetrics((m) => (m.offset === offset && m.width === width ? m : { ...m, offset, width }));
        return;
      }
      committedHeight = height;
      setMetrics({ offset, height, width });
    };

    // Before the first read, so a restored grid opens already scrolled rather
    // than flashing at the top and jumping. The saved number is the offset along
    // whichever axis the grid scrolls on.
    if (initialScrollTop !== undefined) {
      if (horizontalRef.current) element.scrollLeft = initialScrollTop;
      else element.scrollTop = initialScrollTop;
    }
    read();
    element.addEventListener('scroll', read, { passive: true });
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => {
      window.clearTimeout(settle);
      element.removeEventListener('scroll', read);
      observer.disconnect();
    };
  }, []);

  const stride = cell + gap;
  // `lines` run across the scroll axis (rows in the dock, columns in the strip);
  // `perLine` is how many cells fit along each one.
  const across = horizontal ? metrics.height : metrics.width;
  const along = horizontal ? metrics.width : metrics.height;
  const perLine = Math.max(1, Math.floor((across + gap) / stride));
  const lines = Math.ceil(ids.length / perLine);

  const first = Math.max(0, Math.floor(metrics.offset / stride) - OVERSCAN);
  const last = Math.min(lines, Math.ceil((metrics.offset + along) / stride) + OVERSCAN);

  const visible: { id: PieceId; x: number; y: number }[] = [];
  for (let line = first; line < last; line++) {
    for (let slot = 0; slot < perLine; slot++) {
      const id = ids[line * perLine + slot];
      if (id === undefined) break;
      visible.push(
        horizontal
          ? { id, x: line * stride, y: slot * stride }
          : { id, x: slot * stride, y: line * stride },
      );
    }
  }
  const extent = Math.max(0, lines * stride - gap);
  const breadth = Math.max(0, perLine * stride - gap);

  return (
    <div
      ref={scroller}
      data-axis={axis}
      className={
        horizontal
          ? 'min-h-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-contain bg-[var(--mat-felt)] px-[12px] pt-[8px]'
          : 'min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[var(--mat-felt)] px-[12px] pt-[8px]'
      }
    >
      {ids.length === 0 ? (
        <p className="px-[4px] py-[24px] text-2 text-[var(--ink-muted)]">
          Nothing under this lens. Every other one is a tap away.
        </p>
      ) : (
        <div
          style={
            horizontal
              ? { position: 'relative', width: extent, height: breadth }
              : { position: 'relative', height: extent }
          }
        >
          {visible.map(({ id, x, y }) => (
            <div key={id} style={{ position: 'absolute', transform: `translate(${x}px, ${y}px)` }}>
              <PieceChip
                pieceId={id}
                bitmap={bitmapOf(id)}
                size={cell}
                isEdge={isEdge(id)}
                onMat={isOnMat(id)}
                onPointerDown={onChipPointerDown}
                onActivate={activate}
                onKeyboardPullOut={onKeyboardPullOut}
                badge={badgeOf ? badgeOf(id) : 0}
                selecting={selecting ?? false}
                arriving={id === arriving}
                scrollAxis={axis}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
