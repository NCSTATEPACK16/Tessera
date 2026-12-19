/**
 * Setup — step 2 of v2's three-step funnel (spec §4): the crop, folded in from
 * step 5a's separate screen, then piece count, mode, and everything else
 * behind More options, with Start pinned in the thumb zone.
 *
 * Ported in shape from `TesseraV3Figma/src/App.tsx`'s `NewPuzzleScreen` step 2
 * (the "Configure" half), restyled onto this repo's real `theme.css` tokens —
 * same convention step 5a used for that prototype's step 1. The prototype's
 * step 2 has no actual-size piece preview and no assists section beyond a
 * bare rotation toggle; both are built fresh here per
 * docs/superpowers/specs/2026-08-02-step-5b-puzzle-setup-design.md.
 */

import { useMemo, useState } from 'react';
import type { SnapDifficulty } from '@/board/snap';
import { seedFromPuzzleId } from '@/core/rng';
import type { RotateSteps } from '@/play/photo';
import { MAX_ZOOM, MIN_ZOOM } from '@/play/photo';
import {
  clampGhostOpacity,
  DEFAULT_PUZZLE_CONFIG,
  defaultPieceCount,
  floorDifficulty,
  GHOST_OPACITY_MAX,
  isLowResForCount,
  PIECE_COUNT_LADDER,
  pieceScreenSize,
} from '@/play/setup';
import type { PuzzleConfig, PuzzleMode } from '@/play/setup';
import { ASPECTS, clampCrop, CropCanvas, cropRectOf, finishCrop, INITIAL_CROP } from './CropCanvas';
import type { CropState } from './CropCanvas';
import { Button, Segmented, Toggle } from './kit';

export interface PuzzleSetupResult {
  /** The cropped, downscaled bitmap — a fresh instance; the caller still owns `source`. */
  source: ImageBitmap;
  seed: number;
  puzzleId: string;
  config: PuzzleConfig;
}

export interface PuzzleSetupProps {
  /** The uncropped photo. */
  source: ImageBitmap;
  onConfirm: (result: PuzzleSetupResult) => void;
  onBack: () => void;
  /** Global Comfort mode preference (App.tsx persists via IndexedDB). */
  comfortMode?: boolean;
  onComfortMode?: (enabled: boolean) => void;
}

/**
 * The swatch shows *relative* piece size at a glance. Phone caps at 28px so
 * the 5-way row stays compact; wide/iPad screens unclamp to 52px so 50, 100,
 * and 150 swatches are visibly distinct (Review #13).
 */
const PHONE_MAX_SWATCH_PX = 28;
const WIDE_MAX_SWATCH_PX = 52;
const MIN_SWATCH_PX = 10;

const MODES: { value: PuzzleMode; label: string; sub: string }[] = [
  { value: 'classic', label: 'Classic', sub: '3 hints' },
  { value: 'zen', label: 'Zen', sub: 'Unlimited hints' },
];

const TOLERANCES: { value: SnapDifficulty; label: string }[] = [
  { value: 'precise', label: 'Precise' },
  { value: 'standard', label: 'Standard' },
  { value: 'generous', label: 'Generous' },
];

export function PuzzleSetup({
  source,
  onConfirm,
  onBack,
  comfortMode,
  onComfortMode,
}: PuzzleSetupProps): React.ReactElement {
  // One-shot, not live: this screen is torn down before any resize matters.
  const viewport = { w: window.innerWidth, h: window.innerHeight };
  const isWide = viewport.w >= 768;
  const maxSwatchPx = isWide ? WIDE_MAX_SWATCH_PX : PHONE_MAX_SWATCH_PX;

  const [targetCount, setTargetCount] = useState<number>(() => defaultPieceCount(isWide));
  const [mode, setMode] = useState<PuzzleMode>(DEFAULT_PUZZLE_CONFIG.mode);
  const [rotation, setRotation] = useState(DEFAULT_PUZZLE_CONFIG.rotation);
  const [difficulty, setDifficulty] = useState<SnapDifficulty>(DEFAULT_PUZZLE_CONFIG.difficulty);
  const [ghostOpacity, setGhostOpacity] = useState(DEFAULT_PUZZLE_CONFIG.assists.ghostOpacity);
  const [edgeHighlight, setEdgeHighlight] = useState(DEFAULT_PUZZLE_CONFIG.assists.edgeHighlight);
  const [largePieceMode, setLargePieceMode] = useState(
    DEFAULT_PUZZLE_CONFIG.assists.largePieceMode,
  );
  const [localComfort, setLocalComfort] = useState(DEFAULT_PUZZLE_CONFIG.assists.comfort);
  const comfort = comfortMode ?? localComfort;
  const toggleComfort = (): void => {
    const next = !comfort;
    if (onComfortMode) onComfortMode(next);
    else setLocalComfort(next);
    if (next) setDifficulty('generous');
  };

  const [crop, setCrop] = useState<CropState>(INITIAL_CROP);
  const [moreOpen, setMoreOpen] = useState(false);
  const rect = useMemo(() => cropRectOf(source, crop), [source, crop]);
  // Piece size and the low-resolution warning are about what will be cut —
  // the cropped region, not the whole photo.
  const cropped = { width: rect.width, height: rect.height };
  const updateCrop = (next: Partial<CropState>): void =>
    setCrop((c) => clampCrop(source, { ...c, ...next }));

  const handleConfirm = (): void => {
    // Minted here, on Start: backing out and choosing again must never reuse
    // a seed (the browser suite stubs `randomUUID` for exactly this call).
    const puzzleId = crypto.randomUUID();
    const config: PuzzleConfig = {
      targetCount,
      mode,
      rotation,
      difficulty: floorDifficulty(difficulty, comfort),
      assists: {
        ghostOpacity: clampGhostOpacity(ghostOpacity),
        edgeHighlight,
        largePieceMode,
        comfort,
        referencePanelOpen: DEFAULT_PUZZLE_CONFIG.assists.referencePanelOpen,
      },
    };
    onConfirm({
      source: finishCrop(source, crop),
      seed: seedFromPuzzleId(puzzleId),
      puzzleId,
      config,
    });
  };

  return (
    <div className="flex h-full flex-col bg-[var(--mat-void)] text-[var(--ink-primary)]">
      <div
        className="mx-auto flex w-full max-w-[72rem] shrink-0 items-center gap-3 px-5 pb-3"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <Button variant="default" aria-label="Back to photos" onClick={onBack}>
          ← Back
        </Button>
        <h1 className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]">
          New puzzle
        </h1>
      </div>

      {/* iPad: the smoked-oak framed crop on the left, archival choices on the right. */}
      <div className="mx-auto flex min-h-0 w-full max-w-[72rem] flex-1 flex-col gap-5 overflow-y-auto px-5 pb-6 md:flex-row md:items-start">
        <div className="flex shrink-0 flex-col gap-2 md:sticky md:top-0 md:w-[58%]">
          <div className="rounded-[var(--radius-lg)] border border-[var(--board-edge)] bg-[var(--board-void)] p-3 shadow-[var(--shadow-card)]">
            <CropCanvas source={source} state={crop} onChange={setCrop} gridCount={targetCount} />
          </div>
          <p className="meta m-0 text-center text-[var(--ink-muted)]">
            Drag to frame · pinch to zoom
          </p>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div>
            <div className="eyebrow mb-2">
              PIECE COUNT
            </div>
            <Segmented
              wrap
              value={targetCount}
              onChange={setTargetCount}
              options={PIECE_COUNT_LADDER.map((count) => {
                const raw = pieceScreenSize(cropped, count, viewport);
                const swatch = Math.max(MIN_SWATCH_PX, Math.min(raw, maxSwatchPx));
                return {
                  value: count,
                  ariaLabel: `Piece count: ${count}`,
                  content: (
                    <span className="flex flex-col items-center justify-end gap-1.5 py-1.5">
                      <span
                        style={{ width: swatch, height: swatch }}
                        className={`rounded-[3px] ${
                          count === targetCount ? 'bg-[var(--accent)]' : 'bg-[var(--ink-muted)]'
                        }`}
                      />
                      <span>{count}</span>
                    </span>
                  ),
                };
              })}
            />
            {isLowResForCount(cropped, targetCount) && (
              // Warns, never blocks. A player who wants a soft 250-piece puzzle of
              // a treasured low-resolution photo is allowed to have one — this
              // only makes sure the softness is not a surprise afterwards.
              <p role="status" className="mt-2 text-1 text-[var(--ink-muted)]">
                This photo is a little small for {targetCount} pieces — they may look soft.
              </p>
            )}
          </div>

          <div>
            <div className="eyebrow mb-2">
              MODE
            </div>
            <div className="grid grid-cols-2 gap-3">
              {MODES.map(({ value, label, sub }) => {
                const selected = mode === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-label={`Mode: ${label}`}
                    aria-pressed={selected}
                    onClick={() => setMode(value)}
                    className={`flex flex-col items-center gap-1 rounded-[var(--radius-md)] px-3 py-3 shadow-[var(--shadow-card)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                      selected
                        ? 'border-2 border-[var(--accent)] bg-[var(--accent-dim)]'
                        : 'border border-[var(--edge-hair)] bg-[var(--mat-raised)] hover:border-[var(--edge-hair-light)]'
                    }`}
                  >
                    <div
                      className={`text-2 ${selected ? 'text-[var(--accent)]' : 'text-[var(--ink-primary)]'}`}
                    >
                      {selected ? `✓ ${label}` : label}
                    </div>
                    <div className="meta text-[var(--ink-muted)]">
                      {sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] px-4 py-3 shadow-[var(--shadow-card)]">
            <div className="min-w-0">
              <div className="text-3 text-[var(--ink-primary)]">Comfort mode</div>
              <div className="meta text-[var(--ink-muted)]">
                Larger 60pt buttons, generous snap, gentle light
              </div>
            </div>
            <Toggle label="Comfort mode" on={comfort} onChange={toggleComfort} />
          </div>

          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls="setup-more-options"
            onClick={() => setMoreOpen((open) => !open)}
            className="touch-target flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] px-4 text-2 text-[var(--ink-primary)] shadow-[var(--shadow-card)] hover:border-[var(--edge-hair-light)]"
          >
            More options
            <span aria-hidden className="text-[var(--ink-muted)]">
              {moreOpen ? '−' : '+'}
            </span>
          </button>

          {moreOpen && (
            <div id="setup-more-options" className="flex flex-col gap-5">
              <div className="rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-4 shadow-[var(--shadow-card)]">
                <div className="eyebrow mb-2">
                  FRAME
                </div>
                <Segmented
                  wrap
                  value={crop.aspect}
                  onChange={(aspect) => updateCrop({ aspect })}
                  options={ASPECTS.map(({ label, value }) => ({
                    value,
                    ariaLabel: `Aspect: ${label}`,
                    content: label,
                  }))}
                />
                <div className="mt-2 flex items-center gap-3">
                  {/* CLAUDE.md: 44pt floor — a bare range input's hit area is only as
                      tall as its thin track, so the box is grown, not the track. */}
                  <input
                    type="range"
                    aria-label="Zoom"
                    min={MIN_ZOOM}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={crop.zoom}
                    onChange={(e) => updateCrop({ zoom: Number(e.target.value) })}
                    className="min-h-[var(--touch-min)] flex-1 accent-[var(--accent)]"
                  />
                  <Button
                    aria-label="Rotate 90 degrees"
                    onClick={() =>
                      updateCrop({ rotateSteps: ((crop.rotateSteps + 1) % 4) as RotateSteps })
                    }
                  >
                    Rotate
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] px-4 py-3 shadow-[var(--shadow-card)]">
                <div className="min-w-0">
                  <div className="text-3 text-[var(--ink-primary)]">Rotation</div>
                  <div className="meta text-[var(--ink-muted)]">
                    Pieces can be rotated — significantly harder
                  </div>
                </div>
                <Toggle label="Rotation" on={rotation} onChange={() => setRotation((r) => !r)} />
              </div>

              <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--edge-hair)] bg-[var(--mat-raised)] p-4 shadow-[var(--shadow-card)]">
                <div className="eyebrow">
                  ASSISTS
                </div>

                <div>
                  <div className="mb-1 text-2 text-[var(--ink-primary)]">Snap tolerance</div>
                  <Segmented
                    wrap
                    value={floorDifficulty(difficulty, comfort)}
                    onChange={setDifficulty}
                    options={TOLERANCES.map(({ value, label }) => ({
                      value,
                      ariaLabel: `Snap tolerance: ${label}`,
                      content: floorDifficulty(difficulty, comfort) === value ? `✓ ${label}` : label,
                      disabled: comfort && value !== 'generous',
                    }))}
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-2 text-[var(--ink-primary)]">
                    <span>Ghost underlay</span>
                    <span className="meta text-[var(--ink-muted)]">
                      {Math.round((ghostOpacity / GHOST_OPACITY_MAX) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="Ghost underlay opacity"
                    min={0}
                    max={GHOST_OPACITY_MAX}
                    step={0.01}
                    value={ghostOpacity}
                    onChange={(e) => setGhostOpacity(Number(e.target.value))}
                    className="min-h-[var(--touch-min)] w-full accent-[var(--accent)]"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="text-2 text-[var(--ink-primary)]">Edge highlight</div>
                  <Toggle label="Edge highlight" on={edgeHighlight} onChange={() => setEdgeHighlight((v) => !v)} />
                </div>

                <div className="flex items-center justify-between">
                  <div className="text-2 text-[var(--ink-primary)]">Large piece mode</div>
                  <Toggle label="Large piece mode" on={largePieceMode} onChange={() => setLargePieceMode((v) => !v)} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Sticky, in the thumb zone, and never below the fold (v2 spec B4). */}
      <div
        className="shrink-0 border-t border-[var(--edge-hair)] bg-[var(--mat-raised)] px-5 pt-3 shadow-[var(--shadow-card)]"
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto w-full max-w-[72rem]">
          <Button variant="primary" size="lg" aria-label="Start cutting" onClick={handleConfirm} className="w-full">
            Start
          </Button>
        </div>
      </div>
    </div>
  );
}
