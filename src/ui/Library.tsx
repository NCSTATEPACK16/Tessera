/**
 * The Puzzles hub (rebuild PR 3a, Review #2) — a rich browsable catalog.
 *
 * No longer an empty screen with a tiny `+` button:
 *   1. `Keep going` horizontal rail when in-progress library items exist.
 *   2. Prominent full-width archival `Use your own photo` upload card (idle,
 *      loading `"Getting your photo ready…"`, and error alert states).
 *   3. All 30 curated photos grouped into browsable framed shelves directly
 *      inside the tab.
 *
 * In-progress thumbnails are the *board*, not the source photo (`PLAN.md`),
 * captured at save time so reading the library is a blob read.
 */

import { useEffect, useRef, useState } from 'react';
import { curatedPhotoUrl, photosByShelf, type CuratedShelf } from '@/play/curated';
import type { LibraryEntry } from '@/persist/library';
import type { PhotoChoice } from './PhotoPicker';
import { ProgressRing } from './ProgressRing';
import { Button, Icon } from './kit';

/** §15's three shelves, in display order and with their human labels. */
const SHELVES: readonly { key: CuratedShelf; label: string }[] = [
  { key: 'wide-and-calm', label: 'Wide and calm' },
  { key: 'dense-and-busy', label: 'Dense and busy' },
  { key: 'one-animal-close', label: 'One animal, close' },
];

export interface LibraryProps {
  entries: readonly LibraryEntry[];
  onOpen: (puzzleId: string) => void;
  onNewPuzzle: () => void;
  /** Inline hub choice handler: upload or curated tile starts Setup directly. */
  onPhotoChosen?: (choice: PhotoChoice) => void;
  uploadBusy?: boolean;
  uploadError?: string | null;
}

function relativeTime(updatedAt: number): string {
  const seconds = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function LibraryCard({
  entry,
  onOpen,
}: {
  entry: LibraryEntry;
  onOpen: (puzzleId: string) => void;
}): React.ReactElement {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(entry.thumbnailBlob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [entry.thumbnailBlob]);

  // The real computed number, never the target (§04) — the same convention
  // `TopBar` already holds to.
  const { cols, rows, mode, placed, total } = entry.snapshot;

  return (
    <button
      type="button"
      aria-label={`Open puzzle: ${cols} × ${rows}`}
      onClick={() => onOpen(entry.puzzleId)}
      className="flex min-w-[216px] max-w-[260px] shrink-0 touch-target flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-2 text-left shadow-[var(--shadow-card)] transition-transform duration-[var(--duration-fast)] ease-[var(--ease-standard)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-sm)] bg-[var(--board-void)]">
        {url && <img src={url} alt="" className="h-full w-full object-cover" />}
        <div className="absolute right-2 top-2 rounded-full bg-[var(--mat-raised)] p-0.5 shadow-[var(--shadow-card)]">
          <ProgressRing completion={total === 0 ? 0 : placed / total} size={32} />
        </div>
      </div>
      <div className="flex flex-col gap-0.5 px-1 pb-1 pt-2">
        <div className="text-2 text-[var(--ink-primary)]">
          {cols} × {rows} · {mode === 'zen' ? 'Zen' : 'Classic'}
        </div>
        <div className="meta text-[var(--ink-muted)]">
          {placed} / {total} · {relativeTime(entry.updatedAt)}
        </div>
      </div>
    </button>
  );
}

export function Library({
  entries,
  onOpen,
  onNewPuzzle,
  onPhotoChosen,
  uploadBusy = false,
  uploadError = null,
}: LibraryProps): React.ReactElement {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = (file: File | undefined): void => {
    if (!file) return;
    if (onPhotoChosen) onPhotoChosen({ kind: 'upload', file });
    else onNewPuzzle();
  };

  const triggerUpload = (): void => {
    if (onPhotoChosen) fileInput.current?.click();
    else onNewPuzzle();
  };

  return (
    <div className="mx-auto flex w-full max-w-[72rem] flex-col gap-6 px-4 pb-8 pt-2 [animation:screen-in_var(--duration-slow)_var(--ease-standard)] lg:px-7">
      <header className="flex items-center justify-between gap-3">
        <h1 className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]">
          Puzzles
        </h1>
        <Button variant="default" aria-label="New puzzle" onClick={onNewPuzzle}>
          <span className="flex items-center gap-1.5">
            <Icon.Plus size={18} />
            <span>New</span>
          </span>
        </Button>
      </header>

      {entries.length > 0 && (
        <section aria-label="Keep going" className="flex flex-col gap-3">
          <h2 className="eyebrow m-0">Keep going</h2>
          <div className="-mr-4 flex gap-3 overflow-x-auto pb-1 pr-4">
            {entries.map((entry) => (
              <LibraryCard key={entry.puzzleId} entry={entry} onOpen={onOpen} />
            ))}
          </div>
        </section>
      )}

      <section aria-label="Use your own photo" className="flex flex-col gap-3">
        <div
          role="button"
          tabIndex={0}
          aria-label="Use your own photo"
          aria-busy={uploadBusy}
          onClick={triggerUpload}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerUpload();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFile(e.dataTransfer.files[0]);
          }}
          className={`flex min-h-[60px] w-full flex-wrap items-center justify-between gap-4 rounded-[var(--radius-lg)] border bg-[var(--mat-raised)] p-5 shadow-[var(--shadow-card)] transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
            dragOver
              ? 'border-[var(--accent)] bg-[var(--accent-dim)]'
              : 'border-[var(--edge-hair)] hover:border-[var(--edge-hair-light)]'
          }`}
        >
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-deep)] text-[var(--accent)]">
              <Icon.Photo size={22} />
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-display text-4 text-[var(--ink-primary)]">
                Use your own photo
              </span>
              <span className="meta text-[var(--ink-muted)]">
                Pick from your library or drop a photo here
              </span>
            </div>
          </div>
          <span className="inline-flex min-h-[var(--touch-min)] items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--accent)] px-4 text-2 text-[var(--ink-on-accent)] shadow-[var(--shadow-accent)]">
            <Icon.Plus size={16} />
            <span>Choose photo</span>
          </span>
        </div>
        {/* Outside the role="button" card: an interactive control nested in
            another is unreachable to VoiceOver, and its click would bubble
            back into the card's own handler. */}
        <input
          ref={fileInput}
          type="file"
          accept="image/*,image/heic,image/heif,.heic,.heif"
          aria-label="Upload a photo"
          tabIndex={-1}
          className="sr-only"
          onChange={(e) => {
            handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {uploadBusy && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] px-4 py-3 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)]"
          >
            Getting your photo ready…
          </div>
        )}

        {uploadError && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--mat-raised)] px-4 py-3 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)]"
          >
            {uploadError}
          </div>
        )}
      </section>

      <div className="flex flex-col gap-6">
        {SHELVES.map(({ key, label }) => (
          <section key={key} className="flex flex-col gap-3">
            <h2 className="eyebrow m-0">{label}</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {photosByShelf(key).map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  aria-label={`Curated photo: ${photo.name}`}
                  disabled={uploadBusy}
                  onClick={() => {
                    if (onPhotoChosen) onPhotoChosen({ kind: 'curated', id: photo.id });
                    else onNewPuzzle();
                  }}
                  className="flex flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-2 text-left shadow-[var(--shadow-card)] transition-transform duration-[var(--duration-fast)] ease-[var(--ease-standard)] hover:border-[var(--edge-hair-light)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed"
                >
                  <div
                    className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-sm)]"
                    style={{ background: photo.dominant[0] ?? 'var(--mat-deep)' }}
                  >
                    <img
                      src={curatedPhotoUrl(photo.id)}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="px-1 pb-1 pt-2 text-2 text-[var(--ink-primary)]">
                    {photo.name}
                    {/* Colour is never the only signal (CLAUDE.md) — a text marker, not a badge colour. */}
                    {photo.difficulty === 'hard' && (
                      <span className="ml-1.5 text-1 text-[var(--ink-muted)]">(hard)</span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
