/**
 * The streak flame (design doc §12's component list).
 *
 * "Never scolds" is behaviour, not decoration: there is no copy here for a
 * broken streak that blames the player, and the at-risk state is phrased as
 * an invitation. The repair *offer* lives in `DailyHub` next to its button —
 * this component only ever states what is true.
 *
 * Colour is never the only signal (`CLAUDE.md`): every pip carries a glyph and
 * a full-sentence label as well as a fill.
 */

import type { DayCell, DayStatus, StreakTone } from '@/daily/streak';

export type { StreakTone };

export interface StreakFlameProps {
  streak: number;
  freezes: number;
  tone: StreakTone;
  /** Length of the prior streak when broken, so copy never prints "0 day streak". */
  previousStreak?: number;
  /** The seven days ending today. Omitted in the compact header form. */
  pips?: readonly DayCell[];
  compact?: boolean;
}

/** One line, stating what is true. Never an admonishment, never "0 day streak". */
export function streakMessage(
  tone: StreakTone,
  streak: number,
  canRepair: boolean,
  previousStreak?: number,
): string {
  if (tone === 'none') return 'Start your daily record.';
  if (tone === 'alive') return `${streak} day${streak === 1 ? '' : 's'} in a row.`;
  if (tone === 'at-risk') return 'Play today’s to keep it going.';
  const prior = previousStreak && previousStreak > 0 ? previousStreak : streak > 0 ? streak : 0;
  if (canRepair) {
    return prior > 0
      ? `Your ${prior} day streak paused. Repair it?`
      : 'Your daily record paused. Repair it?';
  }
  return 'A fresh record starts today.';
}

const PIP_GLYPH: Record<DayStatus, string> = {
  completed: '●',
  frozen: '◇',
  missed: '·',
  today: '○',
  future: '·',
  inactive: '·',
};

export const PIP_LABEL: Record<DayStatus, string> = {
  completed: 'completed',
  frozen: 'covered by a freeze',
  missed: 'not played',
  today: 'today, not played yet',
  future: 'still to come',
  inactive: 'before you started',
};

function pipClass(status: DayStatus): string {
  switch (status) {
    case 'completed':
      return 'bg-[var(--accent)] text-[var(--ink-on-accent)]';
    case 'frozen':
      return 'border border-dashed border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--accent)]';
    case 'today':
      return 'border-2 border-[var(--ink-primary)] text-[var(--ink-primary)]';
    default:
      return 'border border-[var(--edge-hair)] bg-[var(--mat-deep)] text-[var(--ink-muted)]';
  }
}

export function StreakFlame({
  streak,
  freezes,
  tone,
  pips,
  compact = false,
}: StreakFlameProps): React.ReactElement {
  if (compact) {
    return (
      <span className="flex items-center gap-1.5">
        <span aria-hidden="true">{tone === 'broken' || tone === 'none' ? '○' : '▲'}</span>
        <span className="meta text-[var(--ink-primary)]">
          {streak > 0 ? streak : 'Daily'}
        </span>
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {streak > 0 ? (
        <div className="flex flex-wrap items-baseline gap-2">
          <span
            className="font-display text-6 leading-none text-[var(--ink-primary)]"
            // §13: the display serif is for the streak number, and tabular so it
            // does not shift width as the count grows.
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {streak}
          </span>
          <span className="meta text-[var(--ink-secondary)]">
            day streak{freezes > 0 ? ` · ${freezes} freeze${freezes === 1 ? '' : 's'}` : ''}
          </span>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <span className="font-display text-5 leading-tight text-[var(--ink-primary)]">
            Daily record
          </span>
          {freezes > 0 && (
            <span className="meta text-[var(--ink-muted)]">
              {freezes} freeze{freezes === 1 ? '' : 's'} saved
            </span>
          )}
        </div>
      )}

      {pips && (
        <div className="flex flex-wrap gap-1.5" role="list" aria-label="This week">
          {pips.map((cell) => (
            <span
              key={cell.dateKey}
              role="listitem"
              aria-label={`${cell.dateKey}: ${PIP_LABEL[cell.status]}`}
              title={`${cell.dateKey}: ${PIP_LABEL[cell.status]}`}
              className={`flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-1 leading-none ${pipClass(
                cell.status,
              )}`}
            >
              <span aria-hidden="true">{PIP_GLYPH[cell.status]}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
