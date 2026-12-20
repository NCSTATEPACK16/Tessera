/**
 * The pinned shelf (§06): "a pinned shelf row sits at the top of the tray and
 * survives every lens."
 *
 * Hidden when empty — a permanently reserved 96pt row is a lot of tray to spend
 * on nothing, and on the iPhone sheet at peek it is most of the tray. A dashed
 * placeholder appears while a chip drag is in flight instead, so the drop target
 * is visible in the one moment it is useful.
 */

import React from 'react';
import type { PieceId } from '@/cut/types';
import { Icon } from './kit';
import { PieceChip } from './PieceChip';

export interface ShelfProps {
  ids: readonly PieceId[];
  cell: number;
  dragging: boolean;
  bitmapOf: (id: PieceId) => ImageBitmap | null;
  isEdge: (id: PieceId) => boolean;
  onChipPointerDown: (pieceId: PieceId, event: React.PointerEvent) => void;
  /**
   * Exposes the row's own DOM node, so `App` can test a release's client point
   * against `getBoundingClientRect()` — the same pattern `isOverTray` already
   * uses. `PlayRuntime` never learns this element exists; only React does.
   */
  rootRef?: React.Ref<HTMLDivElement> | undefined;
  /** The tray is in select mode (§06): a tap toggles instead of unpinning. */
  selecting?: boolean;
  /** 1-based selection order for a piece, or 0. */
  badgeOf?: (id: PieceId) => number;
  /** A tap while `selecting` — toggles the chip into/out of the pull-out selection. */
  onToggle?: (id: PieceId) => void;
  /** A tap while not selecting — sends the piece back without deploying it. */
  onUnpin?: (id: PieceId) => void;
}

export function Shelf({
  ids,
  cell,
  dragging,
  bitmapOf,
  isEdge,
  onChipPointerDown,
  rootRef,
  selecting,
  badgeOf,
  onToggle,
  onUnpin,
}: ShelfProps): React.ReactElement | null {
  if (ids.length === 0 && !dragging) return null;

  const activate = selecting ? (onToggle ?? ((): void => {})) : (onUnpin ?? ((): void => {}));

  return (
    <div
      ref={rootRef}
      aria-label="Shelf"
      // A recessed well (modernize §5): the shelf reads as a place pieces are
      // kept, below the felt rather than another row on it.
      className={[
        'mx-[12px] flex shrink-0 items-center gap-[8px] overflow-x-auto px-[12px] py-[6px]',
        'rounded-[var(--radius-md)] border bg-[var(--mat-deep)] shadow-[inset_0_1px_3px_rgb(31_27_24/0.08)]',
        ids.length === 0 ? 'border-dashed border-[var(--edge-hair-light)]' : 'border-[var(--edge-hair)]',
      ].join(' ')}
    >
      <span className="flex shrink-0 items-center gap-[4px] text-1 text-[var(--ink-secondary)]">
        <Icon.Pin />
        Pinned
      </span>
      {ids.length === 0 ? (
        <p className="py-[8px] text-1 text-[var(--ink-muted)]">Drop a piece here to keep it.</p>
      ) : (
        ids.map((id) => (
          <PieceChip
            key={id}
            pieceId={id}
            bitmap={bitmapOf(id)}
            size={cell}
            isEdge={isEdge(id)}
            onMat={false}
            pinned
            onPointerDown={onChipPointerDown}
            onActivate={() => activate(id)}
            badge={badgeOf ? badgeOf(id) : 0}
            selecting={selecting ?? false}
          />
        ))
      )}
    </div>
  );
}
