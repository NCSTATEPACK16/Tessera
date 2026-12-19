/**
 * The hint button (§07/§12). Bottom-right, thumb-adjacent per the design
 * mockup — the same corner on both dock and phone. Modernize C4: a 52pt
 * lightbulb, its allowance a numeral badge that bumps once when spent.
 *
 * Tap fires Tier 1 (free, unlimited — "the default button behaviour").
 * Holding past a threshold escalates to Tier 2, and further to Tier 3 — the
 * design doc confirms tap/hold for tiers 1/2 but never specifies what
 * escalates to Tier 3. This is that gesture, documented as a judgment call in
 * `src/play/hints.ts`, not something read out of the spec.
 *
 * No press-position tracking here, unlike `TrayDrag`/`PointerMachine`: this is
 * a button, not a piece, so there is no drag-vs-tap arbitration to run —
 * only a hold-duration read at release.
 */

import { useRef } from 'react';
import type { HintTier } from '@/play/hints';
import { tierForHoldMs } from '@/play/hints';
import { Icon } from './kit';

export interface HintButtonProps {
  /** Whether a loose piece has been tapped to receive the hint. */
  hasTarget: boolean;
  /**
   * v2 spec §5.1: hints left, or `null` for unlimited (Zen), which shows no
   * number. At 0 the pill dims but stays live — tier 1 never costs anything.
   */
  count: number | null;
  onFire: (tier: HintTier) => boolean;
  /** v2 spec §5.3: the corner opposite a left dock, so it stays thumb-adjacent. */
  corner?: 'left' | 'right';
}

export function HintButton({
  hasTarget,
  count,
  onFire,
  corner = 'right',
}: HintButtonProps): React.ReactElement {
  const downAt = useRef<number | null>(null);
  const firedByPointer = useRef(false);

  return (
    <button
      type="button"
      aria-label={
        (count === null ? 'Hint' : `Hint, ${count} left`) +
        (hasTarget ? '' : ' — tap a loose piece first')
      }
      disabled={!hasTarget}
      // §07: "if the player places the piece mid-hint" is a model concern, not
      // this button's — `PlaySession.useHint` and the renderer's decay timers
      // own that, not a disabled state here.
      onPointerDown={() => {
        firedByPointer.current = false;
        downAt.current = performance.now();
      }}
      onPointerUp={() => {
        const startedAt = downAt.current;
        downAt.current = null;
        if (startedAt === null) return;
        firedByPointer.current = true;
        onFire(tierForHoldMs(performance.now() - startedAt));
      }}
      onPointerLeave={() => {
        // A drag off the button cancels rather than firing whatever tier the
        // hold happened to reach — the same "no accidental commit" posture
        // every other press-based gesture in this app takes.
        downAt.current = null;
      }}
      onClick={() => {
        // Pointer taps already fired via `onPointerUp` with hold-tier timing.
        // Switch Control / screen readers / synthetic clicks land here directly.
        if (firedByPointer.current) {
          firedByPointer.current = false;
          return;
        }
        onFire(1);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onFire(1);
      }}
      style={{
        position: 'absolute',
        ...(corner === 'left'
          ? { left: 'max(16px, env(safe-area-inset-left))' }
          : { right: 'max(16px, env(safe-area-inset-right))' }),
        // `--sheet-clearance`: the height of whatever overlays the bottom of
        // the viewport right now — the phone sheet at its current height, 0
        // when docked. Without it the button sits under the sheet: invisible,
        // and unclickable because the sheet intercepts the pointer first. A
        // CSS variable written by `App.updateInsets`, never a prop: the sheet
        // moves every frame of a drag, and a prop would re-render the tray
        // with it.
        bottom: 'max(calc(var(--sheet-clearance, 0px) + 16px), env(safe-area-inset-bottom))',
      }}
      className="touch-target pointer-events-auto z-10 flex h-[max(52px,var(--touch-min))] w-[max(52px,var(--touch-min))] items-center justify-center rounded-[var(--radius-pill)] border border-[var(--edge-hair-light)] bg-[var(--mat-raised)] text-[var(--ink-primary)] shadow-[var(--shadow-raise)] transition-colors hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:border-[var(--edge-hair)] disabled:bg-[var(--mat-deep)] disabled:text-[var(--ink-muted)] disabled:shadow-none"
    >
      <Icon.Lightbulb size={22} />
      {count !== null && (
        // C4: the count as a numeral badge. Keyed on the count, so a spend
        // remounts it and the bump plays once; nothing ever loops.
        <span
          key={count}
          data-hint-badge
          aria-hidden
          className={`absolute right-0 top-0 flex h-[18px] min-w-[18px] items-center justify-center rounded-[var(--radius-pill)] px-[4px] font-data text-1 tabular-nums text-[var(--ink-on-accent)] ${
            count === 0 ? 'bg-[var(--ink-secondary)]' : 'bg-[var(--accent)]'
          }`}
          style={{ animation: 'badge-bump var(--duration-base) var(--ease-standard)' }}
        >
          {count}
        </span>
      )}
    </button>
  );
}
