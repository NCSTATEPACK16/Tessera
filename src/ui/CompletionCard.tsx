/**
 * The Puzzle Card (§11 wireframe 05) — the completion payoff, replacing step
 * 5c's placeholder banner. The composed PNG carries the title, time, count,
 * clean-run badge and attribution; this screen shows it and offers the four
 * actions beneath it.
 *
 * No exclamation marks, no confetti — the lit photo is the reward (§15).
 */

import { useEffect, useState } from 'react';
import type { CardMeta } from '@/play/card';
import { cardDateLabel, formatElapsed } from '@/play/card';
import { composeSpoilerCard } from '@/render/card';
import { Button, Modal } from './kit';

export interface CompletionCardProps {
  meta: CardMeta;
  /** The composed card PNG. Shown here, shared, and saved. */
  cardBlob: Blob;
  canGoHarder: boolean;
  /** The next rung up (§15: named, in the moment of confidence). */
  nextCount: number | null;
  onAgainHarder: () => void;
  onDone: () => void;
  onNewPuzzle: () => void;
  /** True when reopened from Collection / Today: hides "New puzzle" and "Again, at N". */
  reopened?: boolean;
  /** Completion timestamp (ms) shown on the archival card; defaults to now. */
  completedAt?: number;
  /**
   * Present only when the puzzle just finished was a daily (design doc screen
   * 10, "Daily variant with streak increment").
   */
  daily?: { streak: number; freezeEarned: boolean };
  /**
   * §16: the guided twelve ends here too, but offers what comes *next*
   * rather than "again, harder" or "new puzzle" — there is no harder rung on
   * a fixed 12-piece tutorial, and "new puzzle" undersells the two real
   * choices. Present only for that one completion.
   */
  firstRun?: { onOwnPhoto: () => void; onDaily: () => void };
}

export function CompletionCard({
  meta,
  cardBlob,
  canGoHarder,
  nextCount,
  onAgainHarder,
  onDone,
  onNewPuzzle,
  reopened = false,
  completedAt,
  daily,
  firstRun,
}: CompletionCardProps): React.ReactElement {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [hidePhoto, setHidePhoto] = useState(false);
  /**
   * The spoiler-free PNG, composed on first request. Share and Save send
   * whichever card is on screen — hiding the photo only on screen would still
   * hand friends the answer.
   */
  const [spoilerBlob, setSpoilerBlob] = useState<Blob | null>(null);
  const shownBlob = hidePhoto && spoilerBlob ? spoilerBlob : cardBlob;

  useEffect(() => {
    if (!hidePhoto || spoilerBlob) return;
    let cancelled = false;
    void composeSpoilerCard(meta).then(
      (blob) => {
        if (!cancelled) setSpoilerBlob(blob);
      },
      (error: unknown) => {
        console.error('[card]', error);
        if (!cancelled) setHidePhoto(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [hidePhoto, spoilerBlob, meta]);

  // A leaked blob URL pins the whole PNG in memory for the session, so it is
  // revoked the moment this card leaves the screen.
  useEffect(() => {
    const url = URL.createObjectURL(shownBlob);
    setImgUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [shownBlob]);

  const dateLabel = meta.dateLabel ?? cardDateLabel(completedAt ?? Date.now());

  const download = (): void => {
    const url = URL.createObjectURL(shownBlob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'tessera.png';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  // Feature-detected: the download is the desktop path, not an error path.
  const share = async (): Promise<void> => {
    const file = new File([shownBlob], 'tessera.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch {
        // A dismissed share sheet is not an error and must not fall through to
        // a surprise download.
        return;
      }
    }
    download();
  };

  return (
    <Modal
      onClose={onDone}
      // A stray tap beside the card must not take the player's next step for
      // them (on the guided twelve, `onDone` is "Now use your own photo").
      closeOnBackdrop={false}
      labelledBy="completion-card-title"
      className="flex max-w-[36rem] flex-col items-center gap-4 p-6"
    >
      <div className="flex w-full flex-col items-center gap-1 text-center">
        <h2
          id="completion-card-title"
          className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]"
        >
          {meta.title}
        </h2>
        <p className="meta m-0 text-[var(--ink-muted)]">
          {`${dateLabel} · ${meta.pieceCount} pieces · ${formatElapsed(meta.elapsedMs)}`}
        </p>
        {daily && (
          <div className="mt-1 flex flex-col items-center">
            <div className="text-2 text-[var(--ink-secondary)]">
              {`Daily done · ${daily.streak} day streak`}
            </div>
            {daily.freezeEarned && (
              <div className="meta text-[var(--ink-muted)]">
                Freeze earned — one missed day is covered.
              </div>
            )}
          </div>
        )}
      </div>

      {daily && (
        <Button
          variant={hidePhoto ? 'primary' : 'outline'}
          aria-pressed={hidePhoto}
          onClick={() => setHidePhoto((prev) => !prev)}
        >
          Hide photo (spoiler-free)
        </Button>
      )}

      {imgUrl && (
        <img
          src={imgUrl}
          alt={hidePhoto && spoilerBlob ? 'Puzzle card, photo hidden' : 'Puzzle card'}
          className="max-h-[52vh] w-auto max-w-full rounded-[var(--radius-md)] border border-[var(--edge-hair)] shadow-[var(--shadow-card)]"
        />
      )}

      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        {/* §16: no harder rung on a fixed 12-piece tutorial, and "new puzzle"
            undersells the two real next steps — replaced entirely, not added
            alongside. Reopened cards hide both too. */}
        {!reopened && !firstRun && canGoHarder && nextCount !== null && (
          <Button
            variant="outline"
            aria-label={`Again, at ${nextCount} pieces`}
            onClick={onAgainHarder}
            className="border-[var(--accent)] text-[var(--accent)]"
          >
            {`Again, at ${nextCount} pieces`}
          </Button>
        )}
        <Button aria-label="Share" onClick={() => void share()}>
          Share
        </Button>
        <Button aria-label="Save" onClick={download}>
          Save
        </Button>
        {!reopened &&
          (firstRun ? (
            <Button aria-label="Today's puzzle" onClick={firstRun.onDaily}>
              Today&rsquo;s puzzle
            </Button>
          ) : (
            <Button aria-label="New puzzle" onClick={onNewPuzzle}>
              New puzzle
            </Button>
          ))}
        <Button
          variant="primary"
          aria-label={firstRun ? 'Now use your own photo' : 'Done'}
          onClick={firstRun ? firstRun.onOwnPhoto : onDone}
        >
          {firstRun ? 'Now use your own photo' : 'Done'}
        </Button>
      </div>

      <p className="m-0 font-display text-1 italic text-[var(--ink-muted)]">Tessera</p>
    </Modal>
  );
}
