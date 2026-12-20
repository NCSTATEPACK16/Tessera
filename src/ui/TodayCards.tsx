/**
 * Today's two compact cards (modernize spec §4): the streak, which leads into
 * the daily hub, and the collection, which leads into the Collection tab.
 *
 * Shape carries every meaning here, never colour alone (§13): a played day is
 * a filled pip, a freeze is a dashed pip with a snowflake, today is a ring.
 * The card is a button, so the pips inside it are presentational to a screen
 * reader; the week they draw is in the button's own name (`streakCardLabel`).
 */

import { useEffect, useState } from 'react';
import type { CompletionRecord } from '@/persist/completions';
import type { DateKey } from '@/daily/dates';
import { weekdayOf } from '@/daily/dates';
import type { DayCell } from '@/daily/streak';
import { MOSAIC_TILES, streakCardLabel } from '@/play/today';
import { Icon } from './kit';

/** An object URL for a blob, revoked when the blob changes or the owner unmounts. */
export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return url;
}

const WEEKDAY_LETTER = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

const CARD =
  'flex min-h-[168px] w-full flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-4 text-left shadow-[var(--shadow-card)] transition-transform duration-[var(--duration-fast)] ease-[var(--ease-standard)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]';

function pipShape(cell: DayCell): string {
  if (cell.status === 'completed') return 'border-[var(--accent)] bg-[var(--accent)] text-[var(--ink-on-accent)]';
  if (cell.status === 'frozen') return 'border-dashed border-[var(--accent)] bg-[var(--accent-dim)] text-[var(--accent)]';
  // Hollow (missed, not yet, to come): `--ink-muted` clears WCAG 1.4.11's
  // 3:1 on `--mat-raised`.
  return 'border-[var(--ink-muted)] bg-[var(--mat-deep)]';
}

export function WeekPips({
  pips,
  today,
}: {
  pips: readonly DayCell[];
  today: DateKey;
}): React.ReactElement {
  return (
    <div aria-hidden="true" className="mt-1 flex flex-wrap gap-1.5">
      {pips.map((cell) => {
        const isToday = cell.dateKey === today;
        return (
          <div
            key={cell.dateKey}
            className={`flex min-w-[20px] flex-1 flex-col items-center gap-1 text-1 ${
              isToday ? 'text-[var(--ink-primary)]' : 'text-[var(--ink-muted)]'
            }`}
          >
            <span
              className={`grid h-[16px] w-[16px] place-items-center rounded-full border-[1.5px] ${pipShape(cell)} ${
                // Today is a ring around whatever the day is — played or not.
                isToday ? 'outline outline-2 outline-offset-1 outline-[var(--accent)]' : ''
              }`}
            >
              {cell.status === 'frozen' && <Icon.Snowflake size={9} />}
              {cell.status === 'completed' && <Icon.Check size={9} />}
            </span>
            <span>{WEEKDAY_LETTER[weekdayOf(cell.dateKey)]}</span>
          </div>
        );
      })}
    </div>
  );
}

export function StreakCard({
  numeral,
  line,
  pips,
  today,
  onOpen,
}: {
  numeral: number;
  line: string;
  pips: readonly DayCell[];
  today: DateKey;
  onOpen: () => void;
}): React.ReactElement {
  const calmLine = numeral === 0 && line === 'Start one today' ? 'Start your daily record' : line;
  return (
    <button
      type="button"
      aria-label={streakCardLabel(numeral, line, pips)}
      onClick={onOpen}
      className={CARD}
    >
      <span className="eyebrow">Daily record</span>
      <WeekPips pips={pips} today={today} />
      <div className="mt-auto flex flex-col gap-0.5 pt-2">
        {numeral > 0 ? (
          <span className="flex flex-wrap items-baseline gap-1.5">
            <span
              className="font-display text-5 leading-none text-[var(--ink-primary)]"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {numeral}
            </span>
            <span className="text-2 text-[var(--ink-secondary)]">day streak</span>
          </span>
        ) : (
          <span className="font-display text-4 leading-tight text-[var(--ink-primary)]">
            {calmLine}
          </span>
        )}
        {numeral > 0 && <span className="meta text-[var(--ink-muted)]">{calmLine}</span>}
      </div>
    </button>
  );
}

function MosaicTile({ entry }: { entry: CompletionRecord }): React.ReactElement {
  const url = useObjectUrl(entry.thumbnailBlob);
  return (
    <span className="block aspect-square overflow-hidden rounded-[6px] border border-[var(--edge-hair)] bg-[var(--mat-deep)]">
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
    </span>
  );
}

export function CollectionCard({
  finished,
  piecesPlaced,
  recent,
  onOpen,
}: {
  finished: number;
  piecesPlaced: number;
  recent: readonly CompletionRecord[];
  onOpen: () => void;
}): React.ReactElement {
  const slots = Array.from({ length: Math.max(0, MOSAIC_TILES - recent.length) }, (_, i) => i);
  return (
    <button
      type="button"
      aria-label={`Collection: ${finished} finished`}
      onClick={onOpen}
      className={CARD}
    >
      <span className="eyebrow">Collection</span>
      <span aria-hidden="true" className="my-1 grid w-full max-w-[208px] grid-cols-4 gap-1">
        {recent.map((entry) => (
          <MosaicTile key={entry.puzzleId} entry={entry} />
        ))}
        {slots.map((i) => (
          <span
            key={i}
            className="block aspect-square rounded-[6px] border border-dashed border-[var(--edge-hair-light)] bg-[var(--mat-deep)]"
          />
        ))}
      </span>
      {finished === 0 ? (
        <span className="mt-auto text-2 text-[var(--ink-secondary)]">
          Finished puzzles hang here.
        </span>
      ) : (
        <div className="mt-auto flex flex-col gap-0.5">
          <span className="text-2 text-[var(--ink-secondary)]">
            <span
              className="font-display text-5 text-[var(--ink-primary)]"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {finished}
            </span>{' '}
            finished
          </span>
          <span className="meta text-[var(--ink-muted)]">
            {piecesPlaced.toLocaleString()} pieces placed
          </span>
        </div>
      )}
    </button>
  );
}
