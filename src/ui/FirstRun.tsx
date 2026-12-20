/**
 * The guided twelve's overlay (§16, step 7).
 *
 * Copy and the skip control only — the board underneath is the ordinary
 * `PlayRuntime`, and this component owns no game logic at all. `first-run.ts`
 * decides *when* a beat changes; this only renders what that beat says.
 *
 * Never a backdrop, never a dialog role: the board keeps taking drags
 * underneath it. Skip and the Comfort toggle are the only interactive
 * elements, so they alone carry `pointer-events-auto` against an otherwise
 * pass-through overlay.
 */

import type { FirstRunBeat } from '@/play/first-run';

export interface FirstRunOverlayProps {
  beat: FirstRunBeat;
  onSkip: () => void;
  /** §C Track 4: "offer Comfort mode by name" — a quiet aside, not part of the beat copy. */
  comfort: boolean;
  onToggleComfort: () => void;
  /** False when `TopBar` renders `Skip` inline beside its controls to avoid collision at 390px. */
  showInlineSkip?: boolean;
}

/** §16's copy, verbatim. Beats with no line here render nothing. */
export const FIRST_RUN_COPY: Partial<Record<FirstRunBeat, string>> = {
  'cold-open': 'Drag a piece where you think it goes.',
  'tray-reveal': 'Pieces live here. Filter them.',
};

export function FirstRunOverlay({
  beat,
  onSkip,
  comfort,
  onToggleComfort,
  showInlineSkip = true,
}: FirstRunOverlayProps): React.ReactElement {
  const copy = FIRST_RUN_COPY[beat];

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div
        className="flex flex-wrap items-start justify-between gap-2 px-4"
        style={{ paddingTop: 'calc(max(10px, env(safe-area-inset-top)) + 76px)' }}
      >
        {/* Always mounted, so the live region exists before its words change:
            a screen reader hears each beat once, from the words on screen. */}
        <div role="status" aria-live="polite" className="flex min-w-0 flex-1 justify-center">
          {copy && (
            <div className="rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] px-4 py-2 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)]">
              {copy}
            </div>
          )}
        </div>
        {showInlineSkip && (
          <button
            type="button"
            aria-label="Skip"
            onClick={onSkip}
            className="touch-target pointer-events-auto shrink-0 min-h-[var(--touch-min)] rounded-[var(--radius-pill)] border border-[var(--edge-hair-light)] bg-[var(--mat-raised)] px-4 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)] hover:bg-[var(--mat-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            Skip
          </button>
        )}
      </div>
      {/* The report's answer to letting the target user opt in without
          self-labelling: named plainly, offered quietly, bottom-left above the
          phone tray clearance so it never overlaps bottom pieces or the tray. */}
      <button
        type="button"
        aria-label="Comfort mode"
        aria-pressed={comfort}
        onClick={onToggleComfort}
        className={`touch-target pointer-events-auto absolute left-[16px] min-h-[var(--touch-min)] rounded-[var(--radius-pill)] border px-4 text-2 shadow-[var(--shadow-card)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
          comfort
            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--ink-on-accent)] shadow-[var(--shadow-accent)]'
            : 'border-[var(--edge-hair-light)] bg-[var(--mat-raised)] text-[var(--ink-primary)] hover:bg-[var(--mat-deep)]'
        }`}
        style={{
          bottom: 'max(calc(var(--sheet-clearance, 0px) + 12px), env(safe-area-inset-bottom))',
        }}
      >
        {comfort ? 'Comfort mode: On' : 'Comfort mode'}
      </button>
    </div>
  );
}
