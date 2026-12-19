/**
 * The lens row and the colour bins (§12's "lens chip").
 *
 * Two rules from §06 are visible here. **All is always one tap from any other
 * lens**, so it is first and never scrolls out of reach. And **Region is
 * disabled rather than hidden** below 1.5× zoom — a control that vanishes
 * teaches nothing, whereas a control that is visibly waiting teaches that
 * zooming in buys something.
 *
 * Colour bins carry a swatch **and a numeral**, because colour is never the only
 * signal.
 */

import { LENSES } from '@/tray/lenses';
import type { Lens } from '@/tray/lenses';
import type { ColourBin } from '@/tray/colour';

const LABEL: Record<Lens, string> = {
  all: 'All',
  edges: 'Edges',
  corners: 'Corners',
  colour: 'Colour',
  region: 'Region',
  recent: 'Recent',
};

export interface LensChipsProps {
  lens: Lens;
  lensArg: number | null;
  counts: Map<Lens, { count: number; enabled: boolean }>;
  bins: readonly ColourBin[];
  binCount: (bin: number) => number;
  onPick: (lens: Lens, arg?: number | null) => void;
  /** §16 Track 4: a single opacity beat on mount — the guided twelve's tray reveal only. */
  pulse?: boolean;
  /**
   * The dock wraps; the sheet scrolls sideways. The dock has the height to
   * spare and no thumb arc to keep a row inside; the sheet has neither.
   */
  wrap: boolean;
}

/**
 * Pill tokens (Alabaster Lightbox rebuild, Review #9): always clears
 * `--touch-min` (44pt standard, 60pt in Comfort mode) with zero opacity-dimmed
 * text — muted labels use `--ink-muted` (6.05–6.75:1 AA+).
 */
const PILL =
  'touch-target relative flex min-h-[var(--touch-min)] shrink-0 items-center gap-[6px] rounded-[var(--radius-pill)] border px-3 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';
const ACTIVE = 'border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--ink-primary)]';
const INACTIVE = 'border-[var(--edge-hair)] bg-[var(--mat-felt)] text-[var(--ink-secondary)] hover:border-[var(--edge-hair-light)]';
const DISABLED = 'cursor-not-allowed border-dashed border-[var(--edge-hair)] bg-[var(--mat-deep)] text-[var(--ink-muted)]';

function rowClass(wrap: boolean): string {
  return wrap
    ? 'flex flex-wrap gap-[8px]'
    : '-mx-[12px] flex gap-[8px] overflow-x-auto px-[12px] [scrollbar-width:none]';
}

export function LensChips({
  lens,
  lensArg,
  counts,
  bins,
  binCount,
  onPick,
  pulse = false,
  wrap,
}: LensChipsProps): React.ReactElement {
  return (
    <div className="flex flex-col gap-[8px]">
      {/* The sheet keeps one row that scrolls sideways: a wrapped second row
          cost the phone sheet a whole chip row of pieces (v2 spec §5.2). */}
      <div
        className={`${rowClass(wrap)} ${pulse ? 'lens-chip-pulse' : ''}`}
        style={wrap ? undefined : { touchAction: 'pan-x' }}
      >
        {LENSES.map((entry) => {
          const meta = counts.get(entry);
          const enabled = meta?.enabled ?? true;
          const active = lens === entry;

          return (
            <button
              key={entry}
              type="button"
              disabled={!enabled}
              aria-pressed={active}
              onClick={() => onPick(entry, entry === 'colour' ? (bins[0]?.index ?? null) : null)}
              title={
                enabled
                  ? undefined
                  : 'Zoom past 1.5× and this shows the pieces that belong in view'
              }
              className={[PILL, 'text-2', !enabled ? DISABLED : active ? ACTIVE : INACTIVE].join(
                ' ',
              )}
            >
              {LABEL[entry]}
              <span className="font-data text-1 tabular-nums text-[var(--ink-muted)]">
                {meta?.count ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {lens === 'colour' && (
        <div className={rowClass(wrap)} style={wrap ? undefined : { touchAction: 'pan-x' }}>
          {bins.map((bin) => (
            <button
              key={bin.index}
              type="button"
              aria-pressed={lensArg === bin.index}
              onClick={() => onPick('colour', bin.index)}
              className={[PILL, 'text-1', lensArg === bin.index ? ACTIVE : INACTIVE].join(' ')}
            >
              <span
                aria-hidden
                className="h-[14px] w-[14px] rounded-[4px] border border-[var(--edge-hair-light)]"
                style={{ background: bin.swatch }}
              />
              {/* The numeral, always. Never the swatch on its own (§06). */}
              <span className="font-data tabular-nums text-[var(--ink-primary)]">
                {bin.mixed ? 'Mixed' : bin.numeral}
              </span>
              <span className="font-data tabular-nums text-[var(--ink-muted)]">
                {binCount(bin.index)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
