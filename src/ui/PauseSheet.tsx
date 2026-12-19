/**
 * The pause sheet (step 5c) — resume, reference image, restart, live
 * settings, leave.
 *
 * Its own lightweight overlay, deliberately not the tray's `Sheet.tsx`: that
 * component is purpose-built for the three-detent tray (peek/half/full, shelf,
 * lenses) and has no shape this screen needs.
 *
 * It renders *over* a still-mounted board. Opening it must never unmount
 * `PlayRuntime` — the board never re-renders through React, and a pause that
 * tore down the runtime would rebuild the whole cut on resume.
 */

import { useEffect, useState } from 'react';
import type { SnapDifficulty } from '@/board/snap';
import type { PuzzleAssists } from '@/play/setup';
import { GHOST_OPACITY_MAX } from '@/play/setup';
import { loadPhoto } from '@/persist/photos';
import { Button, Modal, Segmented, SettingsGroup, SettingsRow, Toggle } from './kit';

export interface PauseSheetProps {
  puzzleId: string;
  onResume: () => void;
  onRestart: () => void;
  onLeave: () => void;
  assists: PuzzleAssists;
  difficulty: SnapDifficulty;
  onAssistsChange: (assists: PuzzleAssists) => void;
  onDifficultyChange: (difficulty: SnapDifficulty) => void;
  /** Global Comfort mode (Review #5). Falls back to `assists.comfort` when omitted. */
  comfortMode?: boolean;
  onComfortMode?: (enabled: boolean) => void;
}

const TOLERANCES: { value: SnapDifficulty; label: string }[] = [
  { value: 'precise', label: 'Precise' },
  { value: 'standard', label: 'Standard' },
  { value: 'generous', label: 'Generous' },
];

export function PauseSheet({
  puzzleId,
  onResume,
  onRestart,
  onLeave,
  assists,
  difficulty,
  onAssistsChange,
  onDifficultyChange,
  comfortMode,
  onComfortMode,
}: PauseSheetProps): React.ReactElement {
  const [confirmingRestart, setConfirmingRestart] = useState(false);
  const [referenceBitmap, setReferenceBitmap] = useState<ImageBitmap | null>(null);
  const isComfort = comfortMode ?? assists.comfort;

  // Every open closes its own bitmap. `ImageBitmap` backing stores are
  // off-heap and GC does not reclaim them promptly, so repeated open/close
  // cycles would otherwise accumulate a full-size photo each time.
  useEffect(() => {
    return () => {
      referenceBitmap?.close();
    };
  }, [referenceBitmap]);

  const openReference = (): void => {
    // A fresh decode from the stored blob, never a shared bitmap: the working
    // copy was transferred to the cutter worker and is detached by now.
    void loadPhoto(puzzleId).then(setReferenceBitmap);
  };

  const closeReference = (): void => {
    referenceBitmap?.close();
    setReferenceBitmap(null);
  };

  if (referenceBitmap) {
    return (
      <Modal
        onClose={closeReference}
        label="Reference image overlay"
        className="flex max-w-[48rem] flex-col items-center gap-3 bg-[var(--board-void)] p-4 text-[var(--ink-on-board)]"
      >
        <canvas
          ref={(el) => {
            if (!el) return;
            el.width = referenceBitmap.width;
            el.height = referenceBitmap.height;
            el.getContext('2d')?.drawImage(referenceBitmap, 0, 0);
          }}
          className="max-h-[75dvh] max-w-full rounded-[var(--radius-sm)] object-contain"
        />
        <Button onClick={closeReference}>Close reference</Button>
      </Modal>
    );
  }

  return (
    <Modal
      placement="bottom"
      onClose={onResume}
      labelledBy="pause-sheet-title"
      className="flex max-w-[34rem] flex-col gap-4 p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="pause-sheet-title"
          className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]"
        >
          Paused
        </h2>
      </div>

      <Button variant="primary" size="lg" aria-label="Resume" onClick={onResume}>
        Resume
      </Button>

      <Button size="lg" aria-label="Reference image" onClick={openReference}>
        Reference image
      </Button>

      {confirmingRestart ? (
        <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-felt)] p-4">
          <div className="text-2 text-[var(--ink-primary)]">
            Are you sure? All progress on this puzzle resets.
          </div>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              aria-label="Cancel restart"
              onClick={() => setConfirmingRestart(false)}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              aria-label="Confirm restart"
              onClick={() => {
                setConfirmingRestart(false);
                onRestart();
              }}
              className="flex-1"
            >
              Restart
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" aria-label="Restart" onClick={() => setConfirmingRestart(true)}>
          Restart
        </Button>
      )}

      <SettingsGroup title="Settings">
        <SettingsRow label="Snap tolerance">
          <Segmented
            wrap
            value={difficulty}
            onChange={onDifficultyChange}
            options={TOLERANCES.map(({ value, label }) => ({
              value,
              ariaLabel: `Snap tolerance: ${label}`,
              content: label,
              // Comfort mode floors tolerance at Generous — the tighter two
              // are disabled, not just re-coloured, while it is on.
              disabled: isComfort && value !== 'generous',
            }))}
          />
        </SettingsRow>

        <SettingsRow
          label="Ghost underlay"
          trailing={
            <span className="meta text-[var(--ink-muted)]">
              {Math.round((assists.ghostOpacity / GHOST_OPACITY_MAX) * 100)}%
            </span>
          }
        >
          <input
            type="range"
            aria-label="Ghost underlay opacity"
            min={0}
            max={GHOST_OPACITY_MAX}
            step={0.01}
            value={assists.ghostOpacity}
            onChange={(e) =>
              onAssistsChange({ ...assists, ghostOpacity: Number(e.target.value) })
            }
            className="min-h-[var(--touch-min)] w-full accent-[var(--accent)]"
          />
        </SettingsRow>

        <SettingsRow
          label="Edge highlight"
          trailing={
            <Toggle
              label="Edge highlight"
              on={assists.edgeHighlight}
              onChange={() =>
                onAssistsChange({ ...assists, edgeHighlight: !assists.edgeHighlight })
              }
            />
          }
        />

        <SettingsRow
          label="Large piece mode"
          trailing={
            <Toggle
              label="Large piece mode"
              on={assists.largePieceMode}
              onChange={() =>
                onAssistsChange({ ...assists, largePieceMode: !assists.largePieceMode })
              }
            />
          }
        />

        <SettingsRow
          label="Comfort mode"
          sub="Larger 60pt targets, generous snaps, softer light"
          trailing={
            <Toggle
              label="Comfort mode"
              on={isComfort}
              onChange={() => {
                const next = !isComfort;
                if (onComfortMode) {
                  onComfortMode(next);
                } else {
                  onAssistsChange({ ...assists, comfort: next });
                  if (next) onDifficultyChange('generous');
                }
              }}
            />
          }
        />
      </SettingsGroup>

      <Button variant="ghost" size="lg" aria-label="Leave" onClick={onLeave}>
        Leave
      </Button>
    </Modal>
  );
}
