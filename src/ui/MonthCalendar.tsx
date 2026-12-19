/**
 * The month calendar of completions (design doc screen 11).
 *
 * A real table, because a calendar without column semantics is an unlabelled
 * list of numbers to a screen reader. Every cell states its own status in
 * words (`CLAUDE.md`: colour is never the only signal), and cells clear the
 * 44pt touch floor even though nothing here is tappable — a 20px grid is
 * unreadable on a phone whether or not you can press it.
 */

import { useState } from 'react';
import { parseDateKey } from '@/daily/dates';
import type { DayCell, DayStatus, MonthGrid } from '@/daily/streak';
import { Icon } from './kit';

export interface MonthCalendarProps {
  grid: MonthGrid;
  /** e.g. "August 2026". Formatted by the caller, which owns the locale. */
  label: string;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  canNextMonth?: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const STATUS_LABEL: Record<DayStatus, string> = {
  completed: 'completed',
  frozen: 'covered by a freeze',
  missed: 'not played',
  today: 'today',
  future: 'still to come',
  inactive: 'before you started',
};

const STATUS_GLYPH: Record<DayStatus, string> = {
  completed: '●',
  frozen: '◇',
  missed: '',
  today: '',
  future: '',
  inactive: '',
};

function cellClass(status: DayStatus, selected: boolean): string {
  const ring = selected ? 'outline-2 outline-offset-1 outline-[var(--accent)]' : '';
  switch (status) {
    case 'completed':
      return `bg-[var(--accent-dim)] text-[var(--accent)] ${ring}`;
    case 'frozen':
      return `border border-dashed border-[var(--accent)] text-[var(--accent)] ${ring}`;
    case 'today':
      return `border-2 border-[var(--ink-primary)] text-[var(--ink-primary)] ${ring}`;
    case 'missed':
      return `text-[var(--ink-secondary)] ${ring}`;
    default:
      return `text-[var(--ink-muted)] ${ring}`;
  }
}

function formatDayDetail(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function MonthCalendar({
  grid,
  label,
  onPrevMonth,
  onNextMonth,
  canNextMonth = false,
}: MonthCalendarProps): React.ReactElement {
  const [selectedDay, setSelectedDay] = useState<DayCell | null>(null);
  const blanks = Array.from({ length: grid.leadingBlanks }, (_, i) => i);
  const cells = [...blanks.map(() => null), ...grid.days];
  const weeks: (typeof cells)[] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));

  const inspected =
    selectedDay && selectedDay.dateKey.startsWith(grid.monthKey) ? selectedDay : null;

  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-4 shadow-[var(--shadow-card)]">
      <div className="flex items-center justify-between gap-2">
        <div className="font-display text-4 text-[var(--ink-primary)]">{label}</div>
        {(onPrevMonth || onNextMonth) && (
          <div className="flex items-center gap-1">
            {onPrevMonth && (
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  setSelectedDay(null);
                  onPrevMonth();
                }}
                className="touch-target flex items-center justify-center rounded-[var(--radius-pill)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] text-[var(--ink-primary)] transition-colors hover:border-[var(--edge-hair-light)]"
              >
                <Icon.Back size={16} />
              </button>
            )}
            {onNextMonth && (
              <button
                type="button"
                aria-label="Next month"
                disabled={!canNextMonth}
                onClick={() => {
                  setSelectedDay(null);
                  onNextMonth();
                }}
                className="touch-target flex items-center justify-center rounded-[var(--radius-pill)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] text-[var(--ink-primary)] transition-colors hover:border-[var(--edge-hair-light)] disabled:cursor-not-allowed disabled:bg-[var(--mat-deep)] disabled:text-[var(--ink-muted)]"
              >
                <span aria-hidden className="inline-flex rotate-180">
                  <Icon.Back size={16} />
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1" aria-label={`Completions, ${label}`}>
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr>
              {WEEKDAYS.map((day) => (
                <th
                  key={day}
                  scope="col"
                  className="pb-1 font-data text-1 font-normal text-[var(--ink-muted)]"
                >
                  <span aria-hidden="true">{day[0]}</span>
                  <span className="sr-only">{day}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week, index) => (
              <tr key={index}>
                {week.map((cell, column) =>
                  cell === null ? (
                    <td key={`blank-${column}`} />
                  ) : (
                    <td key={cell.dateKey} className="p-0 text-center align-middle">
                      <button
                        type="button"
                        aria-label={`${cell.dateKey}: ${STATUS_LABEL[cell.status]}`}
                        aria-pressed={inspected?.dateKey === cell.dateKey}
                        onClick={() => setSelectedDay(cell)}
                        className={`touch-target flex w-full flex-col items-center justify-center rounded-[var(--radius-sm)] px-1 py-1.5 font-data text-1 tabular-nums transition-colors ${cellClass(
                          cell.status,
                          inspected?.dateKey === cell.dateKey,
                        )}`}
                      >
                        <span aria-hidden="true" className="leading-none">
                          {parseDateKey(cell.dateKey).day}
                        </span>
                        {STATUS_GLYPH[cell.status] && (
                          <span aria-hidden="true" className="mt-0.5 text-1 leading-none">
                            {STATUS_GLYPH[cell.status]}
                          </span>
                        )}
                      </button>
                    </td>
                  ),
                )}
                {/* Pad the last week so the final row keeps its column widths. */}
                {week.length < 7 &&
                  Array.from({ length: 7 - week.length }, (_, i) => <td key={`pad-${i}`} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p
        role="status"
        className="m-0 min-h-[1.25rem] border-t border-[var(--edge-hair)] pt-2 text-1 text-[var(--ink-muted)]"
      >
        {inspected
          ? `${formatDayDetail(inspected.dateKey)} · ${STATUS_LABEL[inspected.status]}`
          : 'Tap any day to inspect your daily record.'}
      </p>
    </div>
  );
}
