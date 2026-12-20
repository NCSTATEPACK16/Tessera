/**
 * Step 5a's photo picker — the first screen of the setup flow, replacing the
 * old hardcoded synthetic image.
 *
 * Ported in shape from `TesseraV3Figma/src/App.tsx`'s `NewPuzzleScreen` step
 * 1 (source toggle + curated grid + upload dropzone), restyled onto this
 * repo's real `theme.css` tokens instead of that prototype's inline `T`
 * object.
 */

import { useRef, useState } from 'react';
import { curatedPhotoUrl, photosByShelf, type CuratedShelf } from '@/play/curated';
import { Button } from './kit';

/** §15's three shelves, in display order and with their human labels. */
const SHELVES: readonly { key: CuratedShelf; label: string }[] = [
  { key: 'wide-and-calm', label: 'Wide and calm' },
  { key: 'dense-and-busy', label: 'Dense and busy' },
  { key: 'one-animal-close', label: 'One animal, close' },
];

export type PhotoChoice = { kind: 'curated'; id: string } | { kind: 'upload'; file: File };

export interface PhotoPickerProps {
  onPhotoChosen: (choice: PhotoChoice) => void;
  /** Surfaced by `App.tsx` when a previously chosen upload failed to decode. */
  error?: string | null;
  /**
   * A chosen photo is still decoding. HEIC conversion is the slow case, and
   * the seconds it takes must never read as a freeze — an older player takes
   * silence as their own mistake and starts tapping again.
   */
  busy?: boolean;
  /**
   * v2: the picker is step 1 of a pushed flow, not a hub — the daily and the
   * wall live on their tabs, so the way out is Back (spec §3, B5).
   */
  onBack?: () => void;
  /** Home's Browse Photos/Upload Yours split. Defaults to 'curated' when omitted. */
  initialSource?: Source;
}

type Source = 'curated' | 'upload';

export function PhotoPicker({
  onPhotoChosen,
  error,
  busy,
  onBack,
  initialSource,
}: PhotoPickerProps): React.ReactElement {
  const [source, setSource] = useState<Source>(initialSource ?? 'curated');
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const handleFile = (file: File | undefined): void => {
    if (!file) return;
    onPhotoChosen({ kind: 'upload', file });
  };

  return (
    <div className="flex h-full flex-col bg-[var(--mat-void)] text-[var(--ink-primary)]">
      <div
        className="mx-auto flex w-full max-w-[64rem] flex-1 flex-col gap-5 overflow-y-auto px-5 pb-6"
        style={{ paddingTop: 'max(20px, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-3">
          {onBack && (
            <Button
              variant="ghost"
              aria-label="Back"
              onClick={onBack}
            >
              ←
            </Button>
          )}
          <div>
            <h1 className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]">
              New puzzle
            </h1>
            <div className="meta mt-0.5 text-[var(--ink-muted)]">
              Pick a photo
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-deep)] p-1">
          <button
            type="button"
            aria-label="Curated photos"
            aria-pressed={source === 'curated'}
            onClick={() => setSource('curated')}
            className={`touch-target flex-1 rounded-[var(--radius-sm)] border px-3 py-2 text-2 transition-colors ${
              source === 'curated'
                ? 'border-[var(--edge-hair)] bg-[var(--mat-raised)] text-[var(--ink-primary)] shadow-[var(--shadow-card)]'
                : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {source === 'curated' ? '✓ ' : ''}Curated photos
          </button>
          <button
            type="button"
            aria-label="Upload photo"
            aria-pressed={source === 'upload'}
            onClick={() => setSource('upload')}
            className={`touch-target flex-1 rounded-[var(--radius-sm)] border px-3 py-2 text-2 transition-colors ${
              source === 'upload'
                ? 'border-[var(--edge-hair)] bg-[var(--mat-raised)] text-[var(--ink-primary)] shadow-[var(--shadow-card)]'
                : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {source === 'upload' ? '✓ ' : ''}+ Upload Photo
          </button>
        </div>

        {busy && (
          <div
            role="status"
            className="rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-4 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)]"
          >
            Getting your photo ready…
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--danger)] bg-[var(--mat-raised)] p-4 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)]"
          >
            {error}
          </div>
        )}

        {source === 'curated' ? (
          SHELVES.map(({ key, label }) => (
            <div key={key} className="flex flex-col gap-3">
              <h2 className="eyebrow m-0">
                {label}
              </h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {photosByShelf(key).map((photo) => {
                  return (
                    // v2 spec §4: a tap advances — no separate confirm. `busy`
                    // guards a second tap while the first photo decodes.
                    <button
                      key={photo.id}
                      type="button"
                      aria-label={`Curated photo: ${photo.name}`}
                      disabled={busy}
                      onClick={() => onPhotoChosen({ kind: 'curated', id: photo.id })}
                      className="flex flex-col overflow-hidden rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-2 text-left shadow-[var(--shadow-card)] transition-transform duration-[var(--duration-fast)] hover:border-[var(--edge-hair-light)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                    >
                      <div
                        className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[var(--radius-sm)] text-5"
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
                      <div className="px-1 pb-1 pt-2">
                        <div className="text-2 text-[var(--ink-primary)]">
                          {photo.name}
                          {/* Colour is never the only signal (CLAUDE.md) — a text marker, not a badge colour. */}
                          {photo.difficulty === 'hard' && (
                            <span className="ml-1.5 text-1 text-[var(--ink-muted)]">
                              (hard)
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label="Drop a photo here or tap to choose a file"
            onClick={() => fileInput.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') fileInput.current?.click();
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
            className={`flex min-h-[160px] flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border-2 border-dashed bg-[var(--mat-raised)] p-10 text-center shadow-[var(--shadow-card)] ${
              dragOver ? 'border-[var(--accent)] bg-[var(--accent-dim)]' : 'border-[var(--edge-hair-light)]'
            }`}
          >
            <div className="meta text-[var(--ink-secondary)]">
              Tap to pick from your library
              <br />
              or drag a photo here
            </div>
            <input
              ref={fileInput}
              type="file"
              // `image/*` already surfaces HEIC assets in the iOS sheet; the
              // explicit types are for the desktop and Android file dialogs,
              // which filter on the list rather than on the wildcard.
              accept="image/*,image/heic,image/heif,.heic,.heif"
              aria-label="Upload a photo"
              className="sr-only"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
          </div>
        )}
      </div>

    </div>
  );
}
