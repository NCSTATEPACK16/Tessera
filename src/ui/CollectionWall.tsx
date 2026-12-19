/**
 * The collection wall (§15) — "a growing mosaic of everything you have
 * finished is a possession, and people do not abandon possessions." The
 * strongest retention lever in the product, and the reason step 8 stopped
 * erasing finished puzzles.
 *
 * A CSS-grid mosaic of `thumbnailBlob` tiles, newest first (the store already
 * sorts). Tapping a tile re-shows its card (`ReopenedCard`).
 *
 * Empty state is an invitation, not an apology (§10, design doc screen 02):
 * one line pointing at the next puzzle. Never a printed zero.
 */

import { useEffect, useState } from 'react';
import type { CompletionRecord } from '@/persist/completions';
import { curatedPhotoById } from '@/play/curated';
import { cardDateLabel } from '@/play/card';
import { localDateKey } from '@/daily/dates';
import { Badge, Icon } from './kit';
import { ReopenedCard } from './ReopenedCard';

export interface CollectionWallProps {
  entries: readonly CompletionRecord[];
}

function WallTile({
  entry,
  onOpen,
}: {
  entry: CompletionRecord;
  onOpen: (entry: CompletionRecord) => void;
}): React.ReactElement {
  const [url, setUrl] = useState<string | null>(null);

  // With 30+ tiles a leaked object URL is real memory, on the device §17 says
  // to profile — revoked on unmount.
  useEffect(() => {
    const objectUrl = URL.createObjectURL(entry.thumbnailBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [entry.thumbnailBlob]);

  const title = (entry.photoId ? curatedPhotoById(entry.photoId)?.name : undefined) ?? 'Your photo';
  // The player's own calendar day — `toISOString` is UTC and names the wrong
  // day for an evening finish west of Greenwich.
  const dateKey = localDateKey(new Date(entry.completedAt));
  const dateLabel = cardDateLabel(entry.completedAt);

  return (
    <button
      type="button"
      // The accessible name carries the facts the image cannot.
      aria-label={`Puzzle finished ${dateKey}, ${title}, ${entry.pieceCount} pieces${entry.cleanRun ? ', clean run' : ''}`}
      onClick={() => onOpen(entry)}
      className="touch-target flex min-w-0 flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-2 text-left shadow-[var(--shadow-card)] transition-[border-color,transform] duration-[var(--duration-fast)] hover:border-[var(--edge-hair-light)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] active:scale-[0.98]"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-sm)] border border-[var(--edge-hair)] bg-[var(--board-void)]">
        {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="flex min-w-0 flex-col gap-1 px-0.5 pb-0.5">
        <div className="truncate font-display text-3 font-normal leading-tight text-[var(--ink-primary)]">
          {title}
        </div>
        <div className="meta text-[var(--ink-muted)]">
          {`${dateLabel} · ${entry.pieceCount} pieces`}
        </div>
        {entry.cleanRun && (
          <div className="pt-0.5">
            {/* A clean run is a glyph *and* a word, never colour alone (§13). */}
            <Badge label="Clean" tone="success" icon={<Icon.Check size={12} />} />
          </div>
        )}
      </div>
    </button>
  );
}

export function CollectionWall({ entries }: CollectionWallProps): React.ReactElement {
  const [selected, setSelected] = useState<CompletionRecord | null>(null);

  return (
    <div className="mx-auto flex w-full max-w-[60rem] flex-col gap-5 p-5 [animation:screen-in_var(--duration-slow)_var(--ease-standard)]">
      <h1 className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]">
        Collection
      </h1>

      {entries.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-5 text-2 text-[var(--ink-muted)] shadow-[var(--shadow-card)]">
          Your finished puzzles gather here. Complete one and it becomes the first.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {entries.map((entry) => (
            <WallTile key={entry.puzzleId} entry={entry} onOpen={setSelected} />
          ))}
        </div>
      )}
      {/* Over the mosaic, which stays put underneath while the card composes. */}
      {selected && <ReopenedCard entry={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
