/**
 * The board runtime — everything under the chrome, wired together and pumped.
 *
 * This is the file React mounts and then leaves alone. **The board never
 * re-renders through React** (§03), so nothing in here is a component and
 * nothing in here holds React state; what crosses back is a handful of numbers
 * that change at human speed, pushed through `notify`.
 *
 * The frame loop is the one from the step-2 harness, unchanged in substance:
 * draw while a spring is running or a finger is down, and stop dead otherwise.
 * "On an idle board with no finger down the app draws nothing at all" is a
 * property of this loop, not of the renderer.
 */

import type { Point, Rect, Size } from '@/core/geom';
import { rngFor } from '@/core/rng';
import { cutInWorker } from '@/cut/cut-client';
import type { CutPiece, PieceId } from '@/cut/types';
import type { SnapDifficulty } from '@/board/snap';
import { AudioEngine } from '@/audio/engine';
import { BoardControls } from '@/input/board-controls';
import { hintsLeft, msUntilNextHint } from '@/play/hints';
import type { HintTier, PuzzleMode } from '@/play/hints';
import { firstRunScatter, gridLayout } from '@/play/layout';
import { CHIP_INSET, HANDOFF_MS, handoffLiftScale } from '@/play/handoff';
import { PlaySession } from '@/play/session';
import type { PlayEvent } from '@/play/session';
import { haptic } from '@/platform';
import type { AccentTokens } from '@/render/accent';
import { adaptiveGhostOpacity, extractAccent, fallbackAccentTokens } from '@/render/accent';
import { TrayModel } from '@/tray/tray';
import {
  MIN_ZOOM,
  REGION_LENS_ZOOM,
  createCamera,
  anchorTopLeft,
  fitCameraInRect,
  fitScale,
  insetWorldRect,
  relativeZoom,
  screenToWorld,
  visibleWorldBounds,
  worldToScreen,
} from '@/render/camera';
import type { Camera } from '@/render/camera';
import { GROUP_CHIP, groupChipRect } from '@/render/group-chip';
import { Renderer } from '@/render/renderer';
import type { GhostSlot } from '@/render/renderer';
import { emptyScene } from '@/render/scene';
import type { Scene, ScenePiece } from '@/render/scene';
import type { PuzzleAssists } from '@/play/setup';
import { floorDifficulty } from '@/play/setup';
import { loadPhoto } from '@/persist/photos';
import { packPieces, unpackPieces } from '@/persist/snapshot';
import type { SessionSnapshot } from '@/persist/snapshot';
import { THUMBNAIL_WIDTH } from '@/persist/thumbnail';
import { lightGain } from '@/render/light';
import type { Lens } from '@/tray/lenses';

/** Every assist off — what a puzzle configured without them saves as. */
const DEFAULT_ASSISTS: PuzzleAssists = {
  ghostOpacity: 0,
  edgeHighlight: false,
  largePieceMode: false,
  comfort: false,
  referencePanelOpen: true,
};

/**
 * How long the camera must be still before the Region lens re-reads it.
 *
 * Not per frame, deliberately. Region membership feeds React, and recomputing it
 * during a pinch would re-render the tray on every frame of the gesture — the
 * exact thing keeping the board out of React was for.
 */
const REGION_SETTLE_MS = 160;

/** Client-space rectangle in CSS px — the dev hook's shape for "is this on screen". */
export interface E2eClientRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface RuntimeSummary {
  status: 'cutting' | 'playing' | 'complete' | 'failed';
  cut: { done: number; total: number; cols: number; rows: number };
  placed: number;
  total: number;
  regionUnlocked: boolean;
  /** Ticks when the visible region has settled somewhere new. */
  regionRevision: number;
  /** Ticks whenever a piece changed hands, so the tray re-reads itself. */
  trayRevision: number;
  /**
   * Modernize §5: the piece that just went home on this tray revision, so its
   * chip can fade in. Null on every other revision, and always null under
   * reduced motion.
   */
  arriving: PieceId | null;
  /** §07: the loose mat piece a hint would act on, or null. Set by a tap. */
  hintTarget: PieceId | null;
  hintsUsed: number;
  /**
   * v2 spec §5.1: what the hint pill shows — `null` in Zen, where hints are
   * unlimited. Refreshed on spend and by one timeout at the next accrual
   * boundary, never per frame.
   */
  hintsLeft: number | null;
  /** §13: the fallback until the cut finishes and the real photo is extracted from. */
  accent: AccentTokens;
  /**
   * §11: the completion card's elapsed time and clean-run badge. Both are
   * frozen into the summary on the `complete` event only — never per frame, so
   * the timer does not turn the summary into a per-tick re-render channel.
   */
  elapsedMs: number;
  cleanRun: boolean;
}

export interface PlayRuntimeOptions {
  container: HTMLElement;
  /** Settings' Sound switch. Absent reads as on. */
  soundEnabled?: boolean;
  source: ImageBitmap;
  seed: number;
  /** Step 5c: the library/save key for this puzzle instance. */
  puzzleId: string;
  /** The curated photo, or null for an upload — written into every snapshot. */
  photoId?: string | null;
  /**
   * Step 5c: reopen a saved session instead of starting fresh.
   *
   * The cut still runs in full — piece bitmaps are never stored, only
   * geometry-independent state is. Only the post-cut board/tray/workset/hint
   * construction diverges.
   */
  restore?: { snapshot: SessionSnapshot };
  targetCount: number;
  difficulty?: SnapDifficulty;
  rotation?: boolean;
  /** Classic or Zen, from step 5b's setup screen. Drives the hint budget. */
  mode?: 'classic' | 'zen';
  /** Step 5b's four assists, chosen on the setup screen. Every field defaults off. */
  assists?: PuzzleAssists;
  /**
   * Step 7's guided twelve: pieces begin scattered loose on the mat rather
   * than parked in the tray, since the tray is not even mounted until four
   * are placed (§16) — there would be nothing to reveal them from otherwise.
   * Defaults true (the tray is home) for every ordinary puzzle.
   */
  startInTray?: boolean;
  reducedMotion?: boolean;
  sound?: boolean;
  /** Viewport coordinates over the tray, so a drop there goes back into it. */
  isOverTray?: (client: Point) => boolean;
  /**
   * Viewport coordinates over the shelf (§06), so a drop there pins rather than
   * just returning. A predicate, like `isOverTray`, because only React knows
   * where its own elements are — the board's release path stays unaware a shelf
   * exists, and `board-controls.ts` gains nothing.
   */
  isOverShelf?: (client: Point) => boolean;
  /**
   * A tray cell's size in CSS px, so a chip pulled onto the mat starts its
   * lift at the chip's own size (`handoff.ts`). Without it the lift starts
   * at full size, which is also what reduced motion gets.
   */
  chipPx?: number;
  /** The tray collapses to peek while a piece is out of it (§06). */
  onDragStateChange?: (dragging: boolean) => void;
  /**
   * Step 5c autosave. Called on every debounced tick and on `interrupt()`.
   *
   * `runtime` is `this` — passed rather than a pre-built snapshot so the
   * caller can supply live chrome state (lens/lensArg/scroll) at the exact
   * moment of saving. This class has no reason to know a lens exists.
   */
  onSave?: (runtime: PlayRuntime, canvas: HTMLCanvasElement | OffscreenCanvas) => void;
  notify: (summary: RuntimeSummary) => void;
}

export class PlayRuntime {
  private readonly renderer: Renderer;
  private readonly audio = new AudioEngine();
  private readonly pieces = new Map<PieceId, CutPiece>();

  session: PlaySession | null = null;
  tray: TrayModel | null = null;
  private controls: BoardControls | null = null;

  private camera: Camera = createCamera();
  private boardW = 0;
  private boardH = 0;
  private pathScale = 1;

  /** Drawn while the cut is still running, before the session can exist (§04). */
  private materialising: ScenePiece[] = [];

  private pumping = false;
  private lastFrameMs = 0;
  /** A chip just adopted from the tray, growing to the lift (`handoff.ts`). */
  private handoff: { t0: number; start: number } | null = null;
  private regionTimer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private hintTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  /**
   * How much of the canvas the chrome is sitting on top of, in CSS pixels.
   *
   * The docked tray is a flex sibling and takes its width out of the canvas, so
   * it contributes nothing here. The iPhone sheet is a fixed overlay *across* the
   * canvas, so it contributes its height — and getting this wrong deals every
   * pulled-out piece behind the sheet, where a drop returns it to the tray.
   */
  private insets = { left: 0, right: 0, top: 0, bottom: 0 };

  /**
   * A 2D context kept only to measure text.
   *
   * Built once and never drawn to. `groupChipRect` takes an injected measurer so
   * it stays pure and testable; this is what the runtime injects, and the
   * renderer injects its own live context instead.
   */
  private measurer: CanvasRenderingContext2D | null = null;

  private readonly summary: RuntimeSummary = {
    status: 'cutting',
    cut: { done: 0, total: 0, cols: 0, rows: 0 },
    placed: 0,
    total: 0,
    regionUnlocked: false,
    regionRevision: 0,
    trayRevision: 0,
    arriving: null,
    hintTarget: null,
    hintsUsed: 0,
    hintsLeft: null,
    accent: fallbackAccentTokens(),
    elapsedMs: 0,
    cleanRun: true,
  };

  /** §07: the loose mat piece the last tap selected, or null. */
  private hintTarget: PieceId | null = null;
  /**
   * Step 5b's setup screen chooses this. Daily is unreachable from the generic
   * "new puzzle" flow — it gets its own hub in step 6 — so the option is
   * narrower than `hints.ts`'s `PuzzleMode`, which still accepts all three.
   */
  private readonly mode: PuzzleMode;
  /**
   * The ghost underlay's own copy of the source photo.
   *
   * `cutInWorker` *transfers* `options.source` to the worker, which detaches it
   * on this thread — drawing it afterwards throws `InvalidStateError` and takes
   * the whole static paint down with it, leaving a blank board. So the copy is
   * taken in `start()`, before the transfer, and only when the assist is on.
   */
  private ghostSource: ImageBitmap | null = null;
  /** The source at thumbnail width, for the library thumbnail's unlit underlay. */
  private thumbSource: ImageBitmap | null = null;
  /** Guards the one-time lazy decode when ghost underlay is turned on mid-session. */
  private ghostLoadPromise: Promise<void> | null = null;
  /** §C Track 3: kept for `ghostSlots()` to build adaptive alpha from `meanColor`. */
  private cutPieces: CutPiece[] = [];
  private reducedMotion: boolean;
  private motionQuery: MediaQueryList | null = null;
  private readonly onMotionChange = (event: MediaQueryListEvent): void => {
    this.setReducedMotion(event.matches);
  };

  /**
   * The pause sheet changes assists and tolerance mid-session, and
   * `options` is readonly. These are the live values every read site in this
   * file uses; `options.assists`/`options.difficulty` are only ever the seed.
   */
  private liveAssists: PuzzleAssists;
  private liveDifficulty: SnapDifficulty;

  constructor(private readonly options: PlayRuntimeOptions) {
    this.renderer = new Renderer({ container: options.container });
    this.mode = options.mode ?? 'classic';
    this.summary.hintsLeft = hintsLeft(0, 0, this.mode);
    this.liveAssists = options.assists ?? DEFAULT_ASSISTS;
    // A puzzle resumed with comfort already on in its saved snapshot must not
    // open at a tighter tolerance than comfort permits.
    this.liveDifficulty = floorDifficulty(options.difficulty ?? 'standard', this.liveAssists.comfort);
    this.reducedMotion = options.reducedMotion ?? prefersReducedMotion();
    this.audio.setMuted(options.soundEnabled === false);
  }

  /** Settings' Sound switch, live. */
  setSoundEnabled(enabled: boolean): void {
    this.audio.setMuted(!enabled);
  }

  /** Updates live reduced-motion state on session and renderer light scale. */
  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    this.session?.setReducedMotion(reduced);
    this.renderer.setLightScale(lightGain(this.liveAssists.comfort || reduced));
    this.render();
  }

  /** Lazily decodes the stored photo so mid-session ghost underlay works even if started at 0%. */
  private ensureGhostSource(): void {
    if (this.ghostSource || this.ghostLoadPromise || this.destroyed) return;
    this.ghostLoadPromise = loadPhoto(this.options.puzzleId)
      .then((bitmap) => {
        if (this.destroyed) {
          bitmap.close();
          return;
        }
        this.ghostSource = bitmap;
        if (this.liveAssists.ghostOpacity > 0) {
          this.renderer.setGhostUnderlay(
            this.ghostSource,
            this.liveAssists.ghostOpacity,
            this.ghostSlots(this.liveAssists),
          );
          this.renderer.invalidate('static');
          this.render();
        }
      })
      .catch((error) => {
        console.error('[ghost]', error);
      })
      .finally(() => {
        this.ghostLoadPromise = null;
      });
  }

  /** §C Track 3: per-piece adaptive alpha for the ghost underlay, from `CutPiece.meanColor`. */
  private ghostSlots(assists: PuzzleAssists): GhostSlot[] | null {
    if (assists.ghostOpacity <= 0 || this.cutPieces.length === 0) return null;
    return this.cutPieces.map((piece) => ({
      x: piece.targetX,
      y: piece.targetY,
      w: piece.worldW,
      h: piece.worldH,
      alpha: adaptiveGhostOpacity(assists.ghostOpacity, piece.meanColor),
    }));
  }

  /** Step 5c: the pause sheet's live settings. */
  setAssists(assists: PuzzleAssists): void {
    this.liveAssists = assists;
    const ghostBitmap =
      assists.ghostOpacity > 0 ? (this.ghostSource ?? this.thumbSource) : null;
    if (assists.ghostOpacity > 0 && !this.ghostSource) {
      this.ensureGhostSource();
    }
    this.renderer.setGhostUnderlay(ghostBitmap, assists.ghostOpacity, this.ghostSlots(assists));
    this.renderer.invalidate('static');
    this.renderer.setEdgeHighlight(assists.edgeHighlight);
    this.renderer.setLightScale(lightGain(assists.comfort || this.reducedMotion));
    this.controls?.setMinRelativeZoom(assists.largePieceMode ? REGION_LENS_ZOOM : MIN_ZOOM);
    this.controls?.setTremorDamping(assists.comfort);
    this.session?.setComfort(assists.comfort);
    this.liveDifficulty = floorDifficulty(this.liveDifficulty, assists.comfort);
    this.session?.setDifficulty(this.liveDifficulty);
    this.render();
    // §C: `snapshot()` reads `this.liveAssists` fresh, but nothing else in
    // this method schedules a write — only play events (snap/return/deploy)
    // do. Without this, an assist change (the reference panel's own
    // open/closed state included) is only ever saved as a side effect of a
    // piece moving afterward, which is not a promise this method's callers
    // can rely on.
    this.scheduleSave();
  }

  setDifficulty(difficulty: SnapDifficulty): void {
    this.liveDifficulty = difficulty;
    this.session?.setDifficulty(difficulty);
  }

  // -------------------------------------------------------------------------

  async start(): Promise<void> {
    try {
      // Before the transfer below detaches it. Costs one full-size bitmap, and
      // only when the player asked for the ghost.
      if (this.liveAssists.ghostOpacity > 0) {
        this.ghostSource = this.copySource(this.options.source);
      }
      // The thumbnail's unlit underlay (modernize C3): always, and small —
      // thumbnail-width, never a second full-size copy.
      this.thumbSource = this.copySource(this.options.source, THUMBNAIL_WIDTH);

      const result = await cutInWorker({
        source: this.options.source,
        seed: this.options.seed,
        targetCount: this.options.targetCount,
        handlers: {
          // The worker streams results asynchronously, so a skip/leave/restart
          // fast enough to call `destroy()` before the cut finishes can land
          // either callback after `this.renderer` has already been torn down
          // (`renderer.destroy()` clears its layer map) — calling `render()`
          // or `materialise()` on it then throws "unknown layer". Same guard
          // as the one below `await cutInWorker(...)`, just reached earlier.
          onGrid: (grid) => {
            if (this.destroyed) return;
            this.boardW = grid.boardW;
            this.boardH = grid.boardH;
            this.pathScale = grid.scale;
            // The real computed number, never the target (§04).
            this.patch({ cut: { done: 0, total: grid.count, cols: grid.cols, rows: grid.rows } });
            this.frameContent();
            this.render();
          },
          onPieces: (batch, done, total) => {
            if (this.destroyed) return;
            this.materialise(batch);
            this.patch({ cut: { ...this.summary.cut, done, total } });
            this.render();
          },
          onError: (message) => console.error('[cut]', message),
        },
      });

      if (this.destroyed) return;
      this.build(result.pieces);
    } catch (error) {
      console.error(error);
      this.patch({ status: 'failed' });
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.motionQuery) {
      this.motionQuery.removeEventListener('change', this.onMotionChange);
      this.motionQuery = null;
    }
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    if (this.regionTimer !== null) clearTimeout(this.regionTimer);
    this.clearHintAccrual();
    this.controls?.destroy();
    this.renderer.setGhostUnderlay(null, 0);
    this.renderer.destroy();
    this.ghostSource?.close();
    this.ghostSource = null;
    this.thumbSource?.close();
    this.thumbSource = null;
    this.audio.suspend();
  }

  /**
   * A detached-proof duplicate of the source photo, for the ghost underlay.
   *
   * `transferToImageBitmap` rather than `createImageBitmap` because this has to
   * be synchronous: the copy must exist before `cutInWorker` transfers the
   * original away, and awaiting here would put the transfer first.
   */
  private copySource(source: ImageBitmap, maxWidth = source.width): ImageBitmap | null {
    try {
      const width = Math.min(source.width, Math.max(1, Math.round(maxWidth)));
      const height = Math.max(1, Math.round((source.height * width) / source.width));
      const canvas = new OffscreenCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(source, 0, 0, width, height);
      return canvas.transferToImageBitmap();
    } catch (error) {
      // A missing ghost is a missing assist, never a blocked puzzle (§13's
      // same posture as `extractAccent`).
      console.error('[ghost]', error);
      return null;
    }
  }

  /** §08: unlock on the first deliberate tap, never before. */
  unlockAudio(): void {
    void this.audio.unlock();
  }

  /** §05: `interrupted` is a first-class state, not an error path. */
  interrupt(): void {
    // `PLAN.md`: a synchronous write on `visibilitychange`, which is the one
    // caller of this method — the debounce cannot be trusted once the tab is
    // on its way to being backgrounded.
    this.saveNow();
    this.controls?.interrupt();
    this.audio.suspend();
  }

  /**
   * A camera still at fit refits to the new size; one the player moved keeps
   * the world under its top-left corner exactly where it was (`anchorTopLeft`).
   * Neither ever moves the board under a finger.
   */
  resize(): void {
    const before = this.viewport;
    this.renderer.resize();
    const after = this.viewport;
    if ((before.w !== after.w || before.h !== after.h) && !this.controls?.busy) {
      if (this.controls?.camera.atFit) this.controls.camera.fit();
      else this.camera = anchorTopLeft(this.camera, before, after);
    }
    this.render();
    this.scheduleRegion();
  }

  fit(): void {
    this.controls?.camera.fit();
    this.render();
    this.scheduleRegion();
  }

  /** The play chrome's zoom buttons: about the visible centre, same clamp as a pinch. */
  zoomBy(factor: number): void {
    this.controls?.camera.zoomBy(factor);
    this.render();
    this.scheduleRegion();
  }

  bitmapOf(pieceId: PieceId): ImageBitmap | null {
    return this.pieces.get(pieceId)?.bitmap ?? null;
  }

  get cameraState(): { x: number; y: number; zoom: number } {
    return { x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom };
  }

  /**
   * Everything this class owns, assembled into the save format. `chrome` is
   * the lens/scroll state this class has no reason to know about — the
   * caller (`App.tsx`) supplies it live at the moment of saving.
   *
   * Required parameters, not optional: a silent "saved with the wrong lens"
   * is exactly the kind of bug an optional argument invites.
   *
   * Returns null while still cutting — there is no session yet to save.
   */
  snapshot(chrome: { lens: Lens; lensArg: number | null; scroll: number }): SessionSnapshot | null {
    const session = this.session;
    const tray = this.tray;
    if (!session || !tray) return null;

    // `inTray` is not derivable from the board — see `SessionSnapshot.tray`.
    const trayIds = session.board.pieces
      .filter((piece) => session.locationOf(piece.id) === 'tray')
      .map((piece) => piece.id);

    return {
      version: 1,
      puzzleId: this.options.puzzleId,
      photoId: this.options.photoId ?? null,
      seed: this.options.seed,
      cols: this.summary.cut.cols,
      rows: this.summary.cut.rows,
      targetCount: this.options.targetCount,
      // `this.mode` is the *hint* mode, which is a wider union ('daily' is
      // step 8's). The save format records the setup mode it was built from.
      mode: this.options.mode ?? 'classic',
      rotation: this.options.rotation ?? false,
      difficulty: this.liveDifficulty,
      assists: this.liveAssists,
      pieces: packPieces(session.board),
      pieceCount: session.board.pieceCount,
      clusters: [...session.board.clusters.values()].map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        rot: c.rot,
        kind: c.kind,
        label: c.label,
        collapsed: c.collapsed,
      })),
      worksets: session.worksets.all().map((w) => ({
        id: w.id,
        label: w.label,
        pieceIds: [...w.pieceIds],
      })),
      camera: this.cameraState,
      tray: {
        order: [...tray.order],
        pinned: [...tray.pinnedIds],
        trayIds,
        lens: chrome.lens,
        lensArg: chrome.lensArg,
        scroll: chrome.scroll,
      },
      timer: {
        elapsedMs: session.elapsedMs(performance.now()),
        running: this.summary.status === 'playing',
      },
      hintsUsed: session.summary.hintsUsed,
      cleanRun: session.summary.cleanRun,
      placed: session.summary.placed,
      total: session.summary.total,
      updatedAt: Date.now(),
    };
  }

  /** The visible world rectangle, or null while the Region lens is locked (§06). */
  visibleRegion(): Rect | null {
    if (this.boardW <= 0) return null;
    const fit = fitScale(this.viewport, this.boardW, this.boardH);
    if (relativeZoom(this.camera.zoom, fit) < REGION_LENS_ZOOM) return null;
    return visibleWorldBounds(this.camera, this.viewport);
  }

  /**
   * Take a piece out of the tray and hand the live pointer to the board.
   *
   * The seam between DOM and canvas is here, and the whole of §06's drag-out
   * depends on it being invisible: deploy on the same event the tray promoted
   * on, adopt the same pointer, and from the next move onward it is an ordinary
   * board drag with the same spring and the same audio at the end of it.
   */
  pullFromTray(pieceId: PieceId, event: PointerEvent): boolean {
    const session = this.session;
    const controls = this.controls;
    if (!session || !controls) return false;

    const rect = this.options.container.getBoundingClientRect();
    const world = screenToWorld(this.camera, this.viewport, {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });

    const clusterId = session.deploy(pieceId, world);
    if (clusterId === null) return false;

    if (!controls.adoptPointer(event, clusterId)) {
      // Camera won the arbitration. The piece stays on the mat where it was
      // taken out — never snapped back, never left half in the tray.
      this.bumpTray();
      this.wake();
      return false;
    }

    this.tray?.touch(pieceId);
    // Pin is a tray-only attribute and is cleared on deploy (spec §3). A piece
    // dragged to the mat is simply on the mat, and returning it does not
    // restore the pin — one less piece of state to keep coherent.
    this.tray?.unpin(pieceId);
    this.startHandoff();
    this.options.onDragStateChange?.(true);
    this.bumpTray();
    this.wake();
    return true;
  }

  /** Pan the camera to a piece the Recent lens found on the mat (§06). */
  locate(pieceId: PieceId): void {
    const session = this.session;
    if (!session || session.locationOf(pieceId) !== 'mat') return;

    const origin = session.board.worldOf(pieceId);
    const piece = session.board.piece(pieceId);
    this.camera = { ...this.camera, x: origin.x + piece.w / 2, y: origin.y + piece.h / 2 };
    // The player asked for this view: a sheet move must not refit it away (R2).
    if (this.controls) this.controls.camera.atFit = false;
    this.render();
    this.scheduleRegion();
  }

  setTrayInsets(insets: { left: number; right: number; top: number; bottom: number }): void {
    this.insets = insets;
  }

  /**
   * Modernize §5: the sheet came to rest at a new detent, so the visible part
   * of the board changed. Refit — eased, 320ms — but only a camera still where
   * the last fit left it (ruling R2), and never under a finger.
   */
  refitIfAtFit(): void {
    const camera = this.controls?.camera;
    if (!camera?.atFit || this.controls?.busy) return;
    camera.fit({ animate: true });
    this.scheduleRegion();
  }

  /** The board container less the top bar and the phone sheet, screen px. */
  private visibleRect(): Rect {
    const { w, h } = this.viewport;
    const { left, right, top, bottom } = this.insets;
    return {
      x: left,
      y: top,
      w: Math.max(1, w - left - right),
      h: Math.max(1, h - top - bottom),
    };
  }

  /**
   * §07: a press on the board that lifted without becoming a drag. Only a
   * lone loose piece is a valid hint target — an island or a placed piece
   * (which `pickCluster` should never hand back, since the board is anchored)
   * is not "a loose piece" in the sense the hint button means it.
   */
  private onBoardTap(clusterId: number): void {
    const session = this.session;
    if (!session) return;

    const cluster = session.board.cluster(clusterId);
    if (cluster.pieceIds.length !== 1) return;
    const pieceId = cluster.pieceIds[0]!;
    if (session.board.isPlaced(pieceId)) return;

    this.hintTarget = pieceId;
    this.patch({ hintTarget: pieceId });
  }

  /**
   * True while any cluster is mid-spring. `App.tsx` polls this before reading
   * `boardCanvas()` for the Puzzle Card or the completion thumbnail — both
   * read the static layer, and a piece still mid-spring lives on the dynamic
   * layer only (`PlaySession.scene()`), so composing while this is true grabs
   * a canvas with a piece-shaped hole in it.
   */
  get animating(): boolean {
    return this.session?.animating ?? false;
  }

  /**
   * §11: the completed board canvas, fully lit — what the Puzzle Card composes
   * from and `captureThumbnail` captures. The completion bloom lives on a
   * separate layer, so this is the assembled photo, seams and all, without the
   * payoff wash baked in.
   */
  boardCanvas(): HTMLCanvasElement {
    return this.renderer.getStaticCanvas();
  }

  /**
   * The library thumbnail (modernize C3): the board framed to itself, photo
   * unlit under the placed pieces. Falls back to the static layer before the
   * board exists. Completions and the card keep `boardCanvas()` — §11's card
   * is the assembled board, and that path is not this one.
   */
  thumbnailCanvas(): HTMLCanvasElement {
    return (
      this.renderer.boardThumbnail(THUMBNAIL_WIDTH, this.thumbSource) ??
      this.renderer.getStaticCanvas()
    );
  }

  /**
   * Fire a hint at `tier` for the last-tapped piece. False (spending nothing)
   * if there is no target or the economy can't afford it — the hint button
   * decides what that looks like.
   */
  fireHint(tier: HintTier): boolean {
    const session = this.session;
    if (!session || this.hintTarget === null) return false;

    const pieceId = this.hintTarget;
    const piece = this.pieces.get(pieceId);
    // The target may have been placed by an ordinary drag since it was
    // tapped — stale rather than wrong, so refuse quietly rather than firing
    // a hint at a piece that no longer needs one.
    if (!piece || session.board.isPlaced(pieceId)) {
      this.hintTarget = null;
      this.patch({ hintTarget: null });
      return false;
    }

    const now = performance.now();
    const ok = session.useHint(pieceId, tier, this.mode, now);
    if (!ok) return false;

    if (tier === 1) {
      // §07: "3×3-piece region", approximated as a square centred on the
      // piece rather than snapped to the true grid — the feather already
      // makes an exact slot illegible, so the region's precise edges are not
      // load-bearing the way the outline's are.
      const cx = piece.targetX + piece.worldW / 2;
      const cy = piece.targetY + piece.worldH / 2;
      this.renderer.fireHintGlow(
        { x: cx - 1.5 * piece.worldW, y: cy - 1.5 * piece.worldH, w: 3 * piece.worldW, h: 3 * piece.worldH },
        now,
      );
    } else if (tier === 2) {
      this.renderer.fireHintOutline(
        { x: piece.targetX, y: piece.targetY, w: piece.worldW, h: piece.worldH },
        now,
      );
    } else {
      // Tier 3 placed it — it is no longer a loose piece to target.
      this.hintTarget = null;
    }

    this.patch({ hintTarget: this.hintTarget, hintsUsed: session.summary.hintsUsed });
    this.wake();
    return true;
  }

  /**
   * Dev-only, for `src/dev/e2e.ts`: auto-place up to `count` unplaced pieces,
   * in id order, through `session.placeHint` — the exact Tier-3 path, so every
   * one is a real union-find merge with its event, save, and tray update. It
   * spends no hint and needs no held button, which is what turns a 50-piece
   * browser-test solve from minutes into one call. Returns how many it placed.
   */
  e2ePlace(count: number): number {
    const session = this.session;
    if (!session) return 0;
    let placedNow = 0;
    for (const pieceId of this.pieces.keys()) {
      if (placedNow >= count) break;
      if (session.board.isPlaced(pieceId)) continue;
      session.placeHint(pieceId);
      placedNow++;
    }
    this.wake();
    return placedNow;
  }

  /**
   * Dev-only, for `src/dev/e2e.ts`: the client-space centre of every loose
   * piece on the mat, so a spec can tap one without hunting for it in pixels.
   */
  e2eLoosePoints(): { id: PieceId; x: number; y: number }[] {
    if (!this.session) return [];
    const rect = this.options.container.getBoundingClientRect();
    return this.session.scene().loose.map((piece) => {
      const at = worldToScreen(this.camera, this.viewport, {
        x: piece.x + piece.w / 2,
        y: piece.y + piece.h / 2,
      });
      return { id: piece.id, x: rect.left + at.x, y: rect.top + at.y };
    });
  }

  /** Dev-only: the client-space centre of a piece's solved slot. */
  e2eSlotPoint(id: PieceId): { x: number; y: number } | null {
    if (!this.session) return null;
    const piece = this.session.board.piece(id);
    const rect = this.options.container.getBoundingClientRect();
    const at = worldToScreen(this.camera, this.viewport, {
      x: piece.targetX + piece.w / 2,
      y: piece.targetY + piece.h / 2,
    });
    return { x: rect.left + at.x, y: rect.top + at.y };
  }

  /** Dev-only: the board frame's client-space rectangle. */
  e2eFrameRect(): E2eClientRect | null {
    if (this.boardW <= 0 || this.boardH <= 0) return null;
    return this.e2eClientRect({ x: 0, y: 0, w: this.boardW, h: this.boardH });
  }

  /** Dev-only: the client-space union of every loose piece's bitmap; null when none. */
  e2eLooseBounds(): E2eClientRect | null {
    const loose = this.session?.scene().loose ?? [];
    if (loose.length === 0) return null;
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    for (const piece of loose) {
      left = Math.min(left, piece.x);
      top = Math.min(top, piece.y);
      right = Math.max(right, piece.x + piece.w);
      bottom = Math.max(bottom, piece.y + piece.h);
    }
    return this.e2eClientRect({ x: left, y: top, w: right - left, h: bottom - top });
  }

  private e2eClientRect(world: Rect): E2eClientRect {
    const rect = this.options.container.getBoundingClientRect();
    const tl = worldToScreen(this.camera, this.viewport, { x: world.x, y: world.y });
    const br = worldToScreen(this.camera, this.viewport, {
      x: world.x + world.w,
      y: world.y + world.h,
    });
    return {
      left: rect.left + tl.x,
      top: rect.top + tl.y,
      right: rect.left + br.x,
      bottom: rect.top + br.y,
    };
  }

  /** The part of the mat the player can actually see and reach, in world units. */
  safeWorldRect(): Rect {
    return insetWorldRect(this.camera, this.viewport, this.insets);
  }

  /**
   * §06's pull-out. Lays the selection out on the safe rect and groups it.
   *
   * Not a drag: this is a button press, so no pointer is adopted and nothing is
   * handed to `BoardControls`. The pieces simply arrive, already workable.
   */
  pullOut(pieceIds: readonly PieceId[]): number {
    const session = this.session;
    if (!session || pieceIds.length < 2) return -1;

    const first = pieceIds[0]!;
    const piece = session.board.piece(first);
    const avoid: Rect = { x: 0, y: 0, w: this.boardW, h: this.boardH };
    const origins = gridLayout(pieceIds.length, piece.w, piece.h, this.safeWorldRect(), avoid);

    const id = session.pullOut(pieceIds, origins);
    for (const pieceId of pieceIds) {
      this.tray?.touch(pieceId);
      // Pin is a tray-only attribute and is cleared on deploy (spec §3). A piece
      // dragged to the mat is simply on the mat, and returning it does not
      // restore the pin — one less piece of state to keep coherent.
      this.tray?.unpin(pieceId);
    }
    this.bumpTray();
    this.wake();
    return id;
  }

  /**
   * Modernize §5 (ruling R5): the selection bar's Pin — every selected piece
   * still in the tray goes onto the shelf. The same `TrayModel.pin` a drop on
   * the shelf reaches through its `return` event, and the same autosave.
   * Returns how many were newly pinned.
   */
  pinPieces(ids: readonly PieceId[]): number {
    const tray = this.tray;
    const session = this.session;
    if (!tray || !session) return 0;
    let pinned = 0;
    for (const id of ids) {
      if (session.locationOf(id) !== 'tray' || tray.isPinned(id)) continue;
      tray.pin(id);
      pinned += 1;
    }
    if (pinned > 0) {
      this.bumpTray();
      this.scheduleSave();
      this.wake();
    }
    return pinned;
  }

  /** §06 D: a plain tap on a pinned shelf chip sends it back, undeployed. */
  unpinFromShelf(pieceId: PieceId): void {
    this.tray?.unpin(pieceId);
    this.bumpTray();
    this.wake();
  }

  /**
   * The group chip under a screen point, or null.
   *
   * The first non-piece hit target in the app. Geometry comes from
   * `groupChipRect`, the same function the renderer draws with — canvas retains
   * no scene graph to ask, so a shared function is what keeps the tap target and
   * the drawn chip from drifting apart.
   *
   * A DOM chip would avoid the question entirely and re-render the tray sixty
   * times a second during a drag, which is precisely what keeping the board out
   * of React was for.
   */
  groupChipAt(screen: Point): number | null {
    const session = this.session;
    if (!session) return null;

    for (const group of session.scene().groups) {
      const at = worldToScreen(this.camera, this.viewport, {
        x: group.bounds.x,
        y: group.bounds.y,
      });
      const rect = groupChipRect(group.label, at, (t) => this.measureChipText(t));
      if (
        screen.x >= rect.x &&
        screen.x <= rect.x + rect.w &&
        screen.y >= rect.y &&
        screen.y <= rect.y + rect.h
      ) {
        return group.id;
      }
    }
    return null;
  }

  /** Tap-to-rename (§06). A relabel, not a structural change — no tray bump. */
  renameGroup(id: number, label: string): void {
    this.session?.worksets.rename(id, label);
    this.wake();
  }

  groupLabel(id: number): string | null {
    return this.session?.worksets.get(id)?.label ?? null;
  }

  // -------------------------------------------------------------------------

  private get viewport(): Size {
    return this.renderer.size;
  }

  private measureChipText(text: string): number {
    if (!this.measurer) {
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return text.length * 7;
      ctx.font = GROUP_CHIP.font;
      this.measurer = ctx;
    }
    return this.measurer.measureText(text).width;
  }

  private build(cut: CutPiece[]): void {
    for (const piece of cut) this.pieces.set(piece.id, piece);
    this.cutPieces = cut;

    const restore = this.options.restore;

    const session = new PlaySession({
      pieces: cut,
      boardW: this.boardW,
      boardH: this.boardH,
      pathScale: this.pathScale,
      difficulty: this.liveDifficulty,
      comfort: this.liveAssists.comfort,
      ...(this.options.startInTray !== undefined ? { startInTray: this.options.startInTray } : {}),
      ...(this.options.rotation !== undefined ? { rotation: this.options.rotation } : {}),
      reducedMotion: this.reducedMotion,
      ...(restore
        ? {
            restoreBoard: {
              clusters: restore.snapshot.clusters,
              pieces: unpackPieces(restore.snapshot.pieces, restore.snapshot.pieceCount),
            },
            restoreInTray: restore.snapshot.tray.trayIds,
            restoreHintsUsed: restore.snapshot.hintsUsed,
            restoreCleanRun: restore.snapshot.cleanRun,
            startedAtMs: performance.now() - restore.snapshot.timer.elapsedMs,
          }
        : {}),
      onEvent: (event) => this.onPlayEvent(event),
    });

    this.session = session;

    // §16's guided twelve: a piece released without ever having moved is
    // still sitting exactly where every one of its real graph neighbours
    // also sits (§04's grid), so `resolveSnap` finds a *real* neighbour in
    // range and merges it into a loose island instead of the board frame —
    // the "own slot" boardFrame exception only ever wins when nothing else
    // does. `startInTray: false` alone is not enough; the pieces must
    // actually be scattered, exactly as the step 1-2 dev harness always did
    // before the tray existed. Skipped on restore — a saved snapshot already
    // has real positions. The layout itself — centred under the board, row
    // length chosen for the viewport — is `firstRunScatter` in `layout.ts`.
    if (!restore && this.options.startInTray === false) {
      const origins = firstRunScatter(
        cut.length,
        this.boardW,
        this.boardH,
        this.viewport,
        rngFor(this.options.seed, 'firstRunScatter', 0),
      );
      for (const [i, piece] of cut.entries()) {
        const origin = origins[i]!;
        session.board.moveCluster(session.board.clusterIdOf(piece.id), origin.x, origin.y);
      }
      session.rebuild();
    }

    this.tray = new TrayModel({
      pieces: cut,
      seed: this.options.seed,
      locationOf: (id) => session.locationOf(id),
    });

    if (restore) {
      this.tray.restoreOrder(restore.snapshot.tray.order);
      this.tray.restorePinned(restore.snapshot.tray.pinned);
      // A Workset is not a cluster, so it is replayed rather than restored —
      // `create` is the only way in, and membership rules apply as they would
      // have on the original pull-out.
      for (const workset of restore.snapshot.worksets) {
        session.worksets.create(workset.pieceIds, workset.label);
      }
    }

    const assists = this.liveAssists;

    this.controls = new BoardControls({
      element: this.options.container,
      session,
      getViewport: () => this.viewport,
      getCamera: () => this.camera,
      setCamera: (next) => {
        this.camera = next;
        this.render();
        this.scheduleRegion();
      },
      getBoard: () => ({ w: this.boardW, h: this.boardH }),
      getVisibleRect: () => this.visibleRect(),
      minRelativeZoom: assists.largePieceMode ? REGION_LENS_ZOOM : undefined,
      tremorDamping: assists.comfort,
      onChange: () => this.wake(),
      interceptRelease: ({ clusterId, client }) => {
        this.options.onDragStateChange?.(false);
        if (!this.options.isOverTray?.(client)) return false;
        // Aimed at the tray, so it goes back in. This is not bounce-back — the
        // player chose a destination and the piece went there.
        // Pinning is that same test, one region smaller (§06). The board's
        // release path stays unaware a shelf exists; `board-controls.ts` gains
        // nothing.
        const pin = this.options.isOverShelf?.(client) ?? false;
        // Read before the return: once home, the piece is no longer in hand.
        const pieceId = session.scene().held[0]?.id ?? null;
        const returned = session.returnToTray(clusterId, pin);
        // Its chip arrives with a short fade (`chip-in`), unless motion is
        // reduced. No flight is drawn: the drop point is over the tray, which
        // in both layouts covers the board canvas a flight would be drawn on.
        if (returned) this.bumpTray(this.reducedMotion ? null : pieceId);
        return returned;
      },
      onTap: (clusterId) => this.onBoardTap(clusterId),
    });

    this.materialising = [];
    // Never lets extraction block the start of play (§13): `extractAccent`
    // itself cannot throw, but this stays outside `try`-free code paths on
    // purpose — a broken accent is a wrong colour, never a blocked puzzle.
    const accent = extractAccent(cut, this.options.seed);
    this.renderer.setAccent(accent.accent);
    this.renderer.setGhostUnderlay(this.ghostSource, assists.ghostOpacity, this.ghostSlots(assists));
    this.renderer.setEdgeHighlight(assists.edgeHighlight);
    this.renderer.setLightScale(lightGain(assists.comfort || this.reducedMotion));
    if (
      this.options.reducedMotion === undefined &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
    ) {
      this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.motionQuery.addEventListener('change', this.onMotionChange);
    }
    this.patch({
      status: 'playing',
      placed: session.summary.placed,
      total: session.summary.total,
      hintsUsed: session.summary.hintsUsed,
      accent,
    });
    this.scheduleHintAccrual();
    this.frameContent();
    this.render();
    this.scheduleRegion();

    // After `frameContent`, deliberately: a restore should reopen exactly
    // where the player left it, not on a freshly fitted view.
    if (restore) {
      const fitted = this.camera;
      this.camera = { ...restore.snapshot.camera };
      // Still "at fit" only if the save was the fitted view; a resumed
      // zoomed-in view is the player's, and a sheet move must keep it (R2).
      if (this.controls) this.controls.camera.atFit = sameView(fitted, this.camera);
      this.render();
    }
  }

  private onPlayEvent(event: PlayEvent): void {
    const now = performance.now();

    if (this.options.sound !== false) {
      switch (event.type) {
        case 'grab':
          void this.audio.play('pickup', { nowMs: now });
          break;
        case 'snap':
          // A merge that pulled in more than the piece itself is a chord, not a
          // note, voiced by how much just joined (§08).
          this.audio.play(event.mergedClusters > 1 ? 'groupMerge' : 'snap', {
            clusterSize: event.mergedSize,
            nowMs: now,
          });
          break;
        case 'miss':
          this.audio.play('invalidDrop', { nowMs: now });
          break;
        case 'edgeFrame':
          this.audio.play('edgeFrame', { nowMs: now });
          break;
        case 'complete':
          this.audio.play('completion', { nowMs: now });
          break;
        case 'hint':
          this.audio.play('hint', { nowMs: now });
          break;
        case 'deploy':
        case 'return':
          // Silent. Moving a piece between the tray and the mat is navigation,
          // and §08's ladder is reserved for contact with the puzzle itself.
          break;
      }
    }

    // Native only, and not gated on `sound` either: §08's parity table layers
    // haptics on top of feedback that is already complete without them.
    if (event.type === 'grab') haptic('pickup');
    else if (event.type === 'snap') haptic('snap');
    else if (event.type === 'complete') haptic('complete');

    // Not gated on `sound`: the light payoff is a separate channel from audio,
    // and muting one has no reason to mute the other (§07/§08 are independent).
    if (event.type === 'complete') {
      this.renderer.completePuzzle(now);
      // Freeze the run's numbers here — the card reads them once, and the
      // timer must not become a per-frame patch (the board never re-renders
      // through React).
      this.clearHintAccrual();
      this.patch({
        status: 'complete',
        elapsedMs: this.session!.elapsedMs(now),
        cleanRun: this.session!.summary.cleanRun,
      });
    }
    if (event.type === 'snap' && event.seam) this.renderer.fireMergeSeam(event.seam, now);
    if (event.type === 'edgeFrame') this.renderer.fireEdgeFrame(now);

    if (event.type === 'snap' && event.placed) {
      for (const piece of this.session!.board.cluster(0).pieceIds) this.tray?.place(piece);
    }
    // Applied from the event rather than at each `returnToTray` call site: the
    // event is the one place every return path converges, present and future,
    // so a caller added later cannot forget to pin (§06).
    if (event.type === 'return' && event.pinned) this.tray?.pin(event.pieceId);
    if (event.type === 'snap' || event.type === 'deploy' || event.type === 'return') {
      this.bumpTray();
    }
    if (this.session) {
      const { placed, total, hintsUsed } = this.session.summary;
      this.patch({ placed, total, hintsUsed });
    }

    // Autosave lives here, inside the runtime, rather than as a React effect
    // keyed on summary state — the board never re-renders through React, and
    // a per-tick subscription would be exactly that.
    this.scheduleSave();
  }

  /** `PLAN.md`: IndexedDB, debounced 800ms. */
  private scheduleSave(): void {
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 800);
  }

  private saveNow(): void {
    if (this.saveTimer !== null) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    if (!this.session || !this.options.onSave) return;
    this.options.onSave(this, this.thumbnailCanvas());
  }

  private materialise(batch: CutPiece[]): void {
    // §04 asks for pieces materialising onto the mat as they arrive from the
    // worker. With the tray as home (§06) they land in a loose band beneath the
    // board rather than scattered over it, so the first thing the player sees is
    // the board they are about to fill rather than a mess on top of it.
    const perRow = Math.max(1, Math.ceil(Math.sqrt(batch.length * 4)));
    for (const [i, piece] of batch.entries()) {
      const index = this.materialising.length;
      this.materialising.push({
        id: piece.id,
        x: (index % perRow) * 0.24,
        y: this.boardH + 0.6 + Math.floor(index / perRow) * 0.24,
        w: piece.worldW,
        h: piece.worldH,
        rot: 0,
        bitmap: piece.bitmap,
        path: piece.path,
        pathScale: this.pathScale,
      });
      void i;
    }
  }

  private frameContent(): void {
    if (this.boardW <= 0 || this.boardH <= 0) return;
    const bounds = this.session
      ? this.session.contentBounds()
      : { x: 0, y: 0, w: this.boardW, h: this.boardH };
    this.camera = fitCameraInRect(
      this.viewport,
      this.visibleRect(),
      bounds,
      { w: this.boardW, h: this.boardH },
      this.liveAssists.largePieceMode ? REGION_LENS_ZOOM : undefined,
    );
    if (this.controls) this.controls.camera.atFit = true;
  }

  /** Modernize §5: the lift starts at the chip's size, not the piece's (`handoff.ts`). */
  private startHandoff(): void {
    this.handoff = null;
    const chipPx = this.options.chipPx;
    const held = this.session?.scene().held[0];
    if (!chipPx || !held || this.reducedMotion) return;
    // The chip fits the same bitmap into its cell less `CHIP_INSET` a side.
    const chip = chipPx * (1 - 2 * CHIP_INSET);
    const start = chip / (Math.max(held.w, held.h) * this.camera.zoom);
    this.handoff = { t0: performance.now(), start };
  }

  private render(): void {
    let scene: Scene = this.session
      ? this.session.scene()
      : {
          ...emptyScene(),
          boardW: this.boardW,
          boardH: this.boardH,
          loose: [...this.materialising],
        };
    const now = performance.now();
    if (this.handoff) {
      const elapsed = now - this.handoff.t0;
      if (elapsed >= HANDOFF_MS || scene.held.length === 0) this.handoff = null;
      else {
        const scale = handoffLiftScale(elapsed, this.handoff.start, scene.heldLift.scale);
        scene = { ...scene, heldLift: { ...scene.heldLift, scale } };
      }
    }
    this.renderer.draw(scene, this.camera);
  }

  private wake(): void {
    if (this.pumping || this.destroyed) return;
    this.pumping = true;
    this.lastFrameMs = 0;
    this.renderer.startAnimating('play');
    requestAnimationFrame(this.pump);
  }

  private readonly pump = (now: number): void => {
    if (this.destroyed) return;

    const dt = this.lastFrameMs === 0 ? 1000 / 60 : now - this.lastFrameMs;
    this.lastFrameMs = now;

    this.controls?.tick(now);
    this.audio.tick(now);
    const stillMoving = this.session?.advance(dt) ?? false;
    // `pressing` counts as busy, or the 120ms long-press timer never gets a tick
    // to fire on — a finger held still would be a finger nothing is listening to.
    const phase = this.controls?.machine.phase;
    const handDown = phase === 'dragging' || phase === 'pressing';

    this.render();

    if (stillMoving || handDown) {
      requestAnimationFrame(this.pump);
    } else {
      this.pumping = false;
      this.lastFrameMs = 0;
      this.renderer.stopAnimating('play');
    }
  };

  /**
   * Re-read the Region lens once the camera has been still for a moment.
   *
   * Debounced rather than per-frame: this call crosses into React, and a pinch
   * that published on every frame would re-render the tray sixty times a second.
   */
  private scheduleRegion(): void {
    if (this.regionTimer !== null) clearTimeout(this.regionTimer);
    this.regionTimer = setTimeout(() => {
      this.regionTimer = null;
      if (this.destroyed) return;

      const region = this.visibleRegion();
      const unlocked = region !== null;
      this.patch({
        regionUnlocked: unlocked,
        regionRevision: this.summary.regionRevision + 1,
      });
    }, REGION_SETTLE_MS);
  }

  private bumpTray(arriving: PieceId | null = null): void {
    this.patch({ trayRevision: this.summary.trayRevision + 1, arriving });
  }

  /**
   * One timeout to the next accrual boundary, rescheduled from itself — the
   * count rises once every ten minutes, so a frame-loop read would be
   * hundreds of thousands of wasted patches for each real change.
   */
  private scheduleHintAccrual(): void {
    this.clearHintAccrual();
    if (!this.session || this.destroyed) return;
    const wait = msUntilNextHint(this.session.elapsedMs(performance.now()), this.mode);
    if (wait === null) return;
    this.hintTimer = setTimeout(() => {
      this.hintTimer = null;
      if (!this.session || this.destroyed) return;
      this.patch({ hintsUsed: this.session.summary.hintsUsed });
      this.scheduleHintAccrual();
    }, wait);
  }

  private clearHintAccrual(): void {
    if (this.hintTimer !== null) clearTimeout(this.hintTimer);
    this.hintTimer = null;
  }

  private patch(next: Partial<RuntimeSummary>): void {
    // `hintsLeft` is derived, so it travels with every `hintsUsed` write and
    // can never disagree with it.
    if (next.hintsUsed !== undefined && this.session) {
      next = {
        ...next,
        hintsLeft: hintsLeft(next.hintsUsed, this.session.elapsedMs(performance.now()), this.mode),
      };
    }
    Object.assign(this.summary, next);
    this.options.notify({ ...this.summary, cut: { ...this.summary.cut } });
  }
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}


/** Two cameras that frame the same view, to within a pixel's worth of drift. */
function sameView(a: Camera, b: Camera): boolean {
  return (
    Math.abs(a.zoom - b.zoom) / a.zoom < 0.005 &&
    Math.abs(a.x - b.x) * a.zoom < 1 &&
    Math.abs(a.y - b.y) * a.zoom < 1
  );
}
