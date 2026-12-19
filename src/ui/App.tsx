/**
 * The product shell.
 *
 * **The board never re-renders through React** (§03). `PlayRuntime` is created
 * once against a ref'd `<div>` and then owns the canvas, the camera, the
 * session, the audio and the frame loop; what crosses back into React is a
 * handful of numbers that change at human speed. Every render of this component
 * is a lens change, a placement, or a resize — never a drag frame.
 *
 * The tray is fed from `TrayModel`, which is recomputed here rather than
 * memoised on piece identity: it is a walk over 250 records on a lens change, and
 * a stale answer would draw a chip for a piece sitting on the mat.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PieceId } from '@/cut/types';
import { MOVE_THRESHOLD_PX } from '@/input/pointer';
import { PlayRuntime } from '@/play/runtime';
import type { RuntimeSummary } from '@/play/runtime';
import { accentFromDominant, fallbackAccentTokens } from '@/render/accent';
import type { Lens } from '@/tray/lenses';
import { DOCK_QUERY, useMediaQuery } from './useMediaQuery';
import { useChrome } from './store';
import { Tray } from './Tray';
import { TopBar } from './TopBar';
import { HintButton } from './HintButton';
import { PhotoPicker } from './PhotoPicker';
import type { PhotoChoice } from './PhotoPicker';
import { PuzzleSetup } from './PuzzleSetup';
import type { PuzzleSetupResult } from './PuzzleSetup';
import type { PuzzleConfig } from '@/play/setup';
import { floorDifficulty, nextHarderCount } from '@/play/setup';
import type { PuzzleAssists } from '@/play/setup';
import type { SnapDifficulty } from '@/board/snap';
import { curatedPhotoById, curatedPhotoUrl, photosByShelf, renderCuratedPhoto } from '@/play/curated';
import { finishCrop, INITIAL_CROP } from './CropCanvas';
import { E2E_PUZZLE_ID, installE2eHook, parseE2eStart } from '@/dev/e2e';
import { downscaleTarget } from '@/play/photo';
import { seedFromPuzzleId } from '@/core/rng';
import { deleteLibraryEntry, listLibrary, saveLibraryEntry } from '@/persist/library';
import {
  loadComfortMode,
  loadSoundEnabled,
  loadTraySide,
  saveComfortMode,
  saveSoundEnabled,
  saveTraySide,
} from '@/persist/prefs';
import { prefersReducedMotion } from '@/play/runtime';
import type { LibraryEntry } from '@/persist/library';
import { loadPhoto, savePhoto } from '@/persist/photos';
import { captureThumbnail } from '@/persist/thumbnail';
import type { SessionSnapshot } from '@/persist/snapshot';
import { completionCount, listCompletions, saveCompletion } from '@/persist/completions';
import type { CompletionRecord } from '@/persist/completions';
import { hasSeenFirstRunSync, loadFirstRunDone, markFirstRunDone } from '@/persist/first-run';
import { FIRST_RUN_PIECES, firstRunStart, firstRunTick } from '@/play/first-run';
import type { FirstRunBeat, FirstRunState } from '@/play/first-run';
import { FirstRunOverlay } from './FirstRun';
import { composeCard } from '@/render/card';
import { cardDateLabel, type CardMeta } from '@/play/card';
import { Library } from './Library';
import { Today } from './Today';
import { collectionSummary, heroModel, photoIdOf, puzzleTitle, streakModel } from '@/play/today';
import { Shell } from './Shell';
import { TAB_SCREEN, tabOf } from './tabs';
import { PlayScreen } from './PlayScreen';
import { PauseSheet } from './PauseSheet';
import { CompletionCard } from './CompletionCard';
import { CollectionWall } from './CollectionWall';
import { dailyFor, dailyPuzzleId, isDailyPuzzleId } from '@/daily/daily';
import { addDays, localDateKey, monthKeyOf } from '@/daily/dates';
import {
  canRepair as canRepairStreak,
  emptyStreak,
  isDone,
  monthGrid,
  recordCompletion,
  repair as repairStreak,
  settle,
  streakLength,
  weekPips,
} from '@/daily/streak';
import type { StreakState } from '@/daily/streak';
import { loadStreak, saveStreak } from '@/persist/daily';
import { DailyHub } from './DailyHub';
import type { StreakTone } from './StreakFlame';
import { CHIP_CELL_PX } from './sheet-detents';
import { DEFAULT_PUZZLE_CONFIG } from '@/play/setup';
import { hintsAvailable } from '@/play/hints';
import { HEIC_HEAD_BYTES, looksLikeHeic, namedLikeHeic } from '@/play/heic';
import { decodeHeicInWorker, readHead } from '@/play/heic-client';

/**
 * Reads a File's natural pixel size without allocating a persistent
 * ImageBitmap — used only to size the resize options passed to the real
 * decode in `handlePhotoChosen`. `Image.decode()` still rasterises once, but
 * nothing keeps that decode alive: the object URL is revoked and the
 * `Image` dropped immediately after, unlike an undisposed `createImageBitmap`
 * result.
 */
async function probeImageSize(file: File): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * CLAUDE.md "Hard numbers": source downscale, max 2560px long edge. Applied
 * at decode time for uploads so `CropCanvas`'s live-preview canvas and its
 * `rasterizeCrop` pass never allocate multiple full-resolution (12MP+)
 * surfaces at once — the final cut output was already capped later in the
 * pipeline, but the intermediate canvases were not.
 */
/**
 * Step 5c: HEIC is what an iPhone shoots by default. Track 1 converts it
 * rather than refusing it, but conversion can still fail — on a device where
 * the WASM will not load, or on a genuinely corrupt file — and when it does,
 * "couldn't open that photo" is technically true and useless.
 */
const HEIC_MESSAGE =
  "HEIC photos aren’t supported directly here — try ‘Most Compatible’ in Settings → Photos, or export as JPEG.";

async function decodeUpload(file: File): Promise<ImageBitmap> {
  try {
    const size = await probeImageSize(file);
    const target = downscaleTarget(size.width, size.height);
    // `imageOrientation: 'from-image'` explicitly, on both branches: the
    // default has varied across engines, and a portrait photo landing
    // sideways is a whole puzzle cut wrong.
    if (target.width === size.width && target.height === size.height) {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    }
    return await createImageBitmap(file, {
      resizeWidth: target.width,
      resizeHeight: target.height,
      resizeQuality: 'high',
      imageOrientation: 'from-image',
    });
  } catch (error) {
    // The browser gets first refusal, always — Safari decodes HEIC natively,
    // and iOS often transcodes to JPEG on the share path. Only once the engine
    // has actually failed is it worth asking whether libheif should be woken.
    const head = await readHead(file, HEIC_HEAD_BYTES);
    if (looksLikeHeic(file, head)) {
      try {
        return await decodeHeicInWorker(file);
      } catch {
        throw new Error(HEIC_MESSAGE);
      }
    }
    // The bytes said no, but the name or MIME type said HEIC. That file is
    // corrupt rather than HEIC, and the player is still better served by the
    // advice than by the generic message — see `namedLikeHeic`.
    if (namedLikeHeic(file)) throw new Error(HEIC_MESSAGE);
    throw error;
  }
}

/**
 * A settling spring is ~120ms (`CLAUDE.md`'s "Snap spring" row), so this
 * resolves in one or two frames in practice. The 500ms cap is defense against
 * a future bug in the settle logic hanging card composition forever — it must
 * never block the player from finishing.
 */
async function waitForSettled(rt: PlayRuntime): Promise<void> {
  const deadline = performance.now() + 500;
  while (rt.animating && performance.now() < deadline) {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }
}

/**
 * Decorative countdown only (Home's daily-reset copy), never a date *key* —
 * `src/daily/dates.ts`'s `localDateKey` stays the only place a local Date is
 * read for that. This one is local to the UI layer on purpose.
 */
function msUntilNextLocalMidnight(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  return next.getTime() - now.getTime();
}

/**
 * The daily's fixed configuration. Everyone plays the same puzzle, so there is
 * no setup screen in the daily flow and nothing here is a player choice.
 * Classic (the hint economy is part of the shared challenge), rotation off
 * (`PLAN.md`: rotation must never be the default), standard tolerance, no
 * assists.
 */
const DAILY_CONFIG = {
  mode: 'classic',
  rotation: false,
  difficulty: DEFAULT_PUZZLE_CONFIG.difficulty,
  assists: DEFAULT_PUZZLE_CONFIG.assists,
} as const;

/**
 * §16: no mode picker, and "rotation never appears in the guided first
 * puzzle." Twelve passes straight through — `PuzzleConfig.targetCount` is a
 * plain number, so `PIECE_COUNT_LADDER` is not widened and 12 never becomes
 * an offerable count on the setup screen. Zen, so the rescue hint at eight
 * can never run out of budget mid-tutorial. `generous` so the first snap
 * lands.
 */
const FIRST_RUN_CONFIG = {
  targetCount: FIRST_RUN_PIECES,
  mode: 'zen',
  rotation: false,
  difficulty: 'generous',
  assists: DEFAULT_PUZZLE_CONFIG.assists,
} as const;

/**
 * The guided twelve's fixed photo. No "hero" designation exists in the
 * curated manifest — a judgment call, not a spec requirement: the "easy"
 * rating on the same "wide and calm" shelf `banff-sunrise-lake` (the
 * manifest's first entry, but rated "hard") sits on, so the very first
 * puzzle a new player sees is never the harder cut.
 */
const FIRST_RUN_PHOTO_ID = 'mountain-lake-reflection';
const FIRST_RUN_PUZZLE_ID = 'first-run';

export function App(): React.ReactElement {
  const boardRef = useRef<HTMLDivElement>(null);
  const trayRef = useRef<HTMLDivElement>(null);
  /** The top bar, measured so the board frames below it (spec §5). */
  const topBarRef = useRef<HTMLElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const runtime = useRef<PlayRuntime | null>(null);

  type SetupPhase =
    | {
        kind: 'picker';
        error: string | null;
        /**
         * A chosen photo is decoding. HEIC conversion can take seconds on an
         * older device, and silence during it reads as "nothing happened" —
         * which the target player takes as their own mistake, not the app's
         * delay. Absent means idle; only `handlePhotoChosen` ever sets it.
         */
        busy?: boolean;
      }
    // `photoId` is the curated photo's id, or null for an upload — carried
    // through so the completion card can credit it (§15) and title it.
    // `source` is the *uncropped* photo: v2 folds the crop into setup, which
    // hands back a fresh cropped bitmap on Start (spec §4).
    | { kind: 'configuring'; source: ImageBitmap; photoId: string | null };

  /**
   * Where the app is, above `setupPhase`. `'checking'` is the single
   * IndexedDB read on mount that decides between the library and the picker —
   * a first-time player must never see an empty library apologising to them.
   */
  type Screen =
    | 'checking'
    | 'home'
    | 'daily'
    | 'library'
    | 'setup'
    | 'playing'
    | 'first-run'
    | 'wall';
  const [screen, setScreen] = useState<Screen>('checking');

  /**
   * §16's coach. `firstRunModel` is the machine's own opaque state (latches);
   * `trayRevealed` is separate React state because the tray-reveal *beat*
   * fires only on the one tick it happens, but the tray, once mounted, must
   * never un-mount — a later beat like 'playing' or 'hint-rescue' must not
   * take it away.
   */
  const [firstRunBeat, setFirstRunBeat] = useState<FirstRunBeat>('cold-open');
  const [trayRevealed, setTrayRevealed] = useState(false);
  const firstRunModel = useRef<FirstRunState>(firstRunStart());
  const lastPlacementAt = useRef(Date.now());
  const prevFirstRunPlaced = useRef(0);
  /** The collection wall's rows, loaded on entry. */
  const [completions, setCompletions] = useState<readonly CompletionRecord[]>([]);
  /** The tab screen the player last stood on — where the picker's Back returns. */
  const lastTabScreen = useRef<Screen>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** Global Comfort mode (Review #5), hydrated from IndexedDB on boot. */
  const [comfortMode, setComfortMode] = useState(false);
  /** Settings' Sound switch, hydrated from IndexedDB on boot. */
  const [soundEnabled, setSoundEnabled] = useState(true);
  /** Live OS reduced-motion preference (Review #6). */
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => prefersReducedMotion());
  /** Polite screen-reader announcer for discrete game/UI events (Review #8). */
  const [announcement, setAnnouncement] = useState('');
  /** Which month `DailyHub` is inspecting (0 = current month). */
  const [calendarMonth, setCalendarMonth] = useState(() => monthKeyOf(localDateKey(new Date())));
  /** Tracks whether a photo pick originated from the inline Puzzles hub so errors stay in place. */
  const photoPickOrigin = useRef<'library' | 'setup'>('setup');
  /** Hookup for 3b's FirstRun tray-reveal latch (Review #3). */
  const firstRunTrayInteracted = useRef(false);
  /**
   * Read once per mount. A session that survives local midnight keeps
   * yesterday's key until the next load, which is correct: the daily the
   * player is holding is the one they started.
   */
  const [today] = useState(() => localDateKey(new Date()));
  const [streak, setStreak] = useState<StreakState>(() => emptyStreak());
  /** Where "Done" and "Leave" go back to. */
  const originScreen = useRef<'daily' | 'library' | 'setup'>('setup');
  /** The picker's source on the next setup entry, read once by `<PhotoPicker>`. */
  const pickerInitialSource = useRef<'curated' | 'upload'>('curated');
  /** Guards the completion recording against re-firing on every render. */
  const recordedDaily = useRef<string | null>(null);
  const [dailyResult, setDailyResult] = useState<{ streak: number; freezeEarned: boolean } | null>(
    null,
  );
  const [libraryEntries, setLibraryEntries] = useState<readonly LibraryEntry[]>([]);
  const [restoreSnapshot, setRestoreSnapshot] = useState<SessionSnapshot | null>(null);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [restartKey, setRestartKey] = useState(0);
  const [liveAssists, setLiveAssists] = useState<PuzzleAssists | null>(null);
  const [liveDifficulty, setLiveDifficulty] = useState<SnapDifficulty | null>(null);
  /** Read at save time, never subscribed to — a scroll must not re-render. */
  const trayScrollRef = useRef(0);
  /** The photo blob is written exactly once per puzzle, not every 800ms. */
  const photoSavedRef = useRef(false);
  /**
   * The autosave currently in flight.
   *
   * Anything that reads or deletes the library has to wait on it first: a
   * `listLibrary()` that overtakes the save shows stale progress, and a
   * `deleteLibraryEntry()` overtaken by one resurrects the entry it just
   * removed.
   */
  const saveInFlight = useRef<Promise<void>>(Promise.resolve());
  /** The one-time photo write, so anything needing a fresh decode can wait. */
  const photoWrite = useRef<Promise<void>>(Promise.resolve());

  const [setupPhase, setSetupPhase] = useState<SetupPhase>({ kind: 'picker', error: null });
  const [playConfig, setPlayConfig] = useState<
    | ({
        source: ImageBitmap;
        seed: number;
        puzzleId: string;
        photoId: string | null;
        /** §16's guided twelve: pieces begin loose on the mat, not in the tray. */
        startInTray?: boolean;
      } & PuzzleConfig)
    | null
  >(null);
  /** The composed Puzzle Card PNG and its meta, ready once a puzzle completes. */
  const [cardBlob, setCardBlob] = useState<Blob | null>(null);
  const [cardMeta, setCardMeta] = useState<CardMeta | null>(null);
  /** Guards the one-time card compose against re-firing on every render. */
  const composedFor = useRef<string | null>(null);

  // Human-speed, not per-frame: flips once when a chip leaves or returns to the
  // tray, never during the drag itself. Drives the shelf's dashed placeholder.
  const [dragging, setDragging] = useState(false);
  // The group chip under a tap, mid-rename. `null` is "no rename open".
  const [renaming, setRenaming] = useState<number | null>(null);

  const [summary, setSummary] = useState<RuntimeSummary>({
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
  });

  // The browser suite's hook (src/dev/e2e.ts). Folded away in a build.
  const summaryRef = useRef(summary);
  summaryRef.current = summary;
  useEffect(() => {
    if (import.meta.env.DEV) {
      installE2eHook(
        () => runtime.current,
        () => (runtime.current ? summaryRef.current : null),
      );
    }
  }, []);

  const docked = useMediaQuery(DOCK_QUERY);
  const chrome = useChrome();

  // The dock side and Comfort mode are preferences, not session state: read
  // once from IndexedDB, and unreadable rows fall back to safe defaults.
  useEffect(() => {
    void loadTraySide().then((side) => useChrome.getState().setTraySide(side));
    void loadSoundEnabled().then(setSoundEnabled);
    void loadComfortMode().then((enabled) => {
      setComfortMode(enabled);
      setLiveAssists((prev) => (prev ? { ...prev, comfort: enabled } : prev));
    });
  }, []);

  // Live OS `prefers-reduced-motion` listener (Review #6).
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent): void => {
      setReducedMotion(event.matches);
      runtime.current?.setReducedMotion(event.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const setGlobalComfort = useCallback((enabled: boolean): void => {
    setComfortMode(enabled);
    void saveComfortMode(enabled);
    setAnnouncement(enabled ? 'Comfort mode on.' : 'Comfort mode off.');
    const active = runtime.current;
    if (active) {
      const current = liveAssists ?? playConfig?.assists ?? DEFAULT_PUZZLE_CONFIG.assists;
      const next: PuzzleAssists = { ...current, comfort: enabled };
      setLiveAssists(next);
      if (enabled) setLiveDifficulty('generous');
      active.setAssists(next);
    } else if (liveAssists) {
      setLiveAssists({ ...liveAssists, comfort: enabled });
    }
  }, [liveAssists, playConfig?.assists]);

  const markFirstRunTrayInteracted = useCallback((): void => {
    firstRunTrayInteracted.current = true;
  }, []);

  const handleKeyboardPullOut = useCallback((pieceId: PieceId): void => {
    const rt = runtime.current;
    const activeSession = rt?.session;
    if (!rt || !activeSession) return;
    if (activeSession.locationOf(pieceId) !== 'tray') return;
    const safe = rt.safeWorldRect();
    const clusterId = activeSession.deploy(pieceId, {
      x: safe.x + safe.w / 2,
      y: safe.y + safe.h / 2,
    });
    if (clusterId === null) return;
    rt.tray?.touch(pieceId);
    rt.tray?.unpin(pieceId);
    rt.locate(pieceId);
    setAnnouncement(`Piece ${pieceId} placed on the mat.`);
  }, []);

  // Read through a ref so the runtime's callbacks never close over a stale
  // layout — the tray's rectangle moves every time the dock is resized.
  const overTray = useRef<(client: { x: number; y: number }) => boolean>(() => false);
  overTray.current = (client) => {
    const rect = trayRef.current?.getBoundingClientRect();
    if (!rect) return false;
    return (
      client.x >= rect.left &&
      client.x <= rect.right &&
      client.y >= rect.top &&
      client.y <= rect.bottom
    );
  };

  // Same test, one region smaller (§06) — a release over the shelf row pins
  // rather than just returning. The shelf renders only while a drag is in
  // flight or it is non-empty, so `shelfRef.current` is null exactly when there
  // is nothing to pin onto, and this correctly answers "no".
  const overShelf = useRef<(client: { x: number; y: number }) => boolean>(() => false);
  overShelf.current = (client) => {
    const rect = shelfRef.current?.getBoundingClientRect();
    if (!rect) return false;
    return (
      client.x >= rect.left &&
      client.x <= rect.right &&
      client.y >= rect.top &&
      client.y <= rect.bottom
    );
  };

  // Modernize §5: when the player moves the sheet to a new detent, the board
  // refits to the space above it — once the sheet has come to rest (120ms
  // with no further resize), never per frame while it moves. A collapse for a
  // drag, and the restore after it, are not the player's choice and refit
  // nothing: the board would shift under the piece they just dropped.
  const refitPending = useRef(false);
  const refitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefit = useCallback((): void => {
    if (refitTimer.current !== null) clearTimeout(refitTimer.current);
    refitTimer.current = setTimeout(() => {
      refitTimer.current = null;
      if (!refitPending.current) return;
      refitPending.current = false;
      runtime.current?.refitIfAtFit();
    }, 120);
  }, []);
  const lastDetent = useRef({ detent: chrome.detent, before: chrome.detentBeforeDrag });
  useEffect(() => {
    const prev = lastDetent.current;
    lastDetent.current = { detent: chrome.detent, before: chrome.detentBeforeDrag };
    if (docked || prev.detent === chrome.detent) return;
    if (chrome.detentBeforeDrag !== null || prev.before !== null) return;
    refitPending.current = true;
    scheduleRefit();
  }, [chrome.detent, chrome.detentBeforeDrag, docked, scheduleRefit]);
  useEffect(
    () => () => {
      if (refitTimer.current !== null) clearTimeout(refitTimer.current);
    },
    [],
  );

  // Shared by the mount effect and the resize effect below, so there is one
  // place that knows how to compute insets rather than two branches that can
  // drift. Keyed on `docked` because the docked tray contributes nothing (a
  // flex sibling already out of the board container) while the phone sheet's
  // height is the whole point.
  const updateInsets = useCallback((): void => {
    const rect = trayRef.current?.getBoundingClientRect();
    // Modernize §5: the board frames below the top bar, too — measured from
    // the board container's own top, since that is where the camera's
    // viewport starts.
    const boardTop = boardRef.current?.getBoundingClientRect().top ?? 0;
    const barBottom = topBarRef.current?.getBoundingClientRect().bottom ?? boardTop;
    const top = Math.max(0, barBottom - boardTop);
    if (docked || !rect) {
      runtime.current?.setTrayInsets({ left: 0, right: 0, top, bottom: 0 });
      setSheetClearance(0);
    } else {
      runtime.current?.setTrayInsets({ left: 0, right: 0, top, bottom: rect.height });
      // The hint button's own floor: the sheet is a fixed overlay across the
      // bottom of the viewport, at every detent, and a button bottom-anchored
      // to the raw viewport sits underneath it — visible in neither layout nor
      // hit-testing. `test/browser/hints.spec.ts` caught this on the phone
      // project; the dock passed because the docked tray is a flex sibling and
      // never overlaps the board at all. A CSS variable, not React state: this
      // runs every frame of a sheet drag, and state here re-rendered the whole
      // tray per frame (whole-branch review, modernize c).
      setSheetClearance(rect.height);
    }
  }, [docked]);

  // The one read that decides the entry screen. Three conditions, not one —
  // each alone is wrong: a player who finished the guided twelve and then
  // deleted everything must not be taught it again, and neither must one who
  // has a real completion on the wall but no puzzle currently in progress.
  useEffect(() => {
    // The synchronous cache first: when it already says "seen", there is no
    // reason to make the IndexedDB round trip below wait on a read whose
    // answer is already known, and it can never be wrong in the direction
    // that matters — a stale/missing cache only ever costs one extra read,
    // never traps a returning player.
    const cachedDone = hasSeenFirstRunSync();
    // Dev-only: `?e2e` boots straight onto a board, for the browser suite.
    // The flag is stripped at once so a reload restores rather than re-cuts.
    const e2e = import.meta.env.DEV ? parseE2eStart(window.location.search) : null;
    if (e2e) {
      history.replaceState(null, '', window.location.pathname);
      void (async () => {
        // The persisted state the old picker walk left behind: the guided
        // twelve skipped, so leaving this board never lands on it.
        await markFirstRunDone();
        // The picker's first tile, which is what `BoardPage.open` taps.
        const photoId = photosByShelf('wide-and-calm')[0]!.id;
        const uncropped = await renderCuratedPhoto(photoId);
        const source = finishCrop(uncropped, INITIAL_CROP);
        uncropped.close();
        const config: PuzzleConfig = {
          ...DEFAULT_PUZZLE_CONFIG,
          targetCount: e2e.targetCount,
          mode: e2e.mode,
        };
        setLiveAssists(config.assists);
        setLiveDifficulty(config.difficulty);
        setPlayConfig({
          source,
          seed: seedFromPuzzleId(E2E_PUZZLE_ID),
          puzzleId: E2E_PUZZLE_ID,
          photoId,
          ...config,
        });
        originScreen.current = 'setup';
        setScreen('playing');
      })();
      return;
    }
    void (async () => {
      const [entries, completions, firstRunDone] = await Promise.all([
        listLibrary(),
        completionCount(),
        cachedDone ? Promise.resolve(true) : loadFirstRunDone(),
      ]);
      setLibraryEntries(entries);

      if (entries.length === 0 && completions === 0 && !firstRunDone) {
        const source = await renderCuratedPhoto(FIRST_RUN_PHOTO_ID);
        setRestoreSnapshot(null);
        photoSavedRef.current = false;
        setLiveAssists(FIRST_RUN_CONFIG.assists);
        setLiveDifficulty(FIRST_RUN_CONFIG.difficulty);
        setPlayConfig({
          source,
          seed: seedFromPuzzleId(FIRST_RUN_PUZZLE_ID),
          puzzleId: FIRST_RUN_PUZZLE_ID,
          photoId: FIRST_RUN_PHOTO_ID,
          targetCount: FIRST_RUN_CONFIG.targetCount,
          mode: FIRST_RUN_CONFIG.mode,
          rotation: FIRST_RUN_CONFIG.rotation,
          difficulty: FIRST_RUN_CONFIG.difficulty,
          assists: FIRST_RUN_CONFIG.assists,
          startInTray: false,
        });
        setScreen('first-run');
        return;
      }

      // Decision 2 of the Home spec: history means at least one in-progress
      // puzzle or one completion, and a profile with history always lands on
      // Home rather than Library — Library is still one tap away.
      const hasHistory = entries.length > 0 || completions > 0;
      if (hasHistory) setCompletions(await listCompletions());
      setScreen(hasHistory ? 'home' : 'setup');
    })();
  }, []);

  // Resets the coach's idle clock whenever `summary.placed` actually rises —
  // the only time-based threshold §16 has is twenty seconds, so this is the
  // one place that reads the wall clock.
  useEffect(() => {
    if (screen !== 'first-run') return;
    if (summary.placed > prevFirstRunPlaced.current) lastPlacementAt.current = Date.now();
    prevFirstRunPlaced.current = summary.placed;
  }, [screen, summary.placed]);

  // The coach's tick — a 1s interval, not per frame: the only time-based
  // threshold is twenty seconds, and a per-frame tick would violate "an idle
  // board draws nothing" for no benefit. Ticks immediately on mount and on
  // every placement change too, so a reveal never waits up to a second.
  useEffect(() => {
    if (screen !== 'first-run') return;

    const tick = (): void => {
      const out = firstRunTick(firstRunModel.current, {
        placed: summary.placed,
        total: summary.total,
        msSinceLastPlacement: Date.now() - lastPlacementAt.current,
        skipped: false,
        trayInteracted: firstRunTrayInteracted.current,
      });
      firstRunModel.current = out.state;
      setFirstRunBeat(out.beat);
      if (out.state.trayRevealed) setTrayRevealed(true);
      if (out.fireHint) {
        runtime.current?.fireHint(1);
        setAnnouncement('Hint shown.');
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [screen, summary.placed, summary.total]);

  /** §16: skip is reachable from any beat. Writes no completion. */
  const handleFirstRunSkip = useCallback((): void => {
    void markFirstRunDone();
    runtime.current?.interrupt();
    setSetupPhase({ kind: 'picker', error: null });
    setScreen('setup');
    setPlayConfig(null);
    // `interrupt()` just autosaved the tutorial board, and left there it shows
    // up on Home as an in-progress puzzle (v2 spec, B6). Deleted only once that
    // write has landed, so the save can never recreate the row behind it.
    void saveInFlight.current
      .catch(() => {})
      .then(() => deleteLibraryEntry(FIRST_RUN_PUZZLE_ID))
      .then(() => listLibrary())
      .then(setLibraryEntries);
  }, []);

  // Settle on open, once: `settle` walks up to yesterday, spending banked
  // freezes on gaps, and is idempotent within a day. The write-back only
  // happens when it actually changed something, so a player who opens the app
  // ten times writes once.
  useEffect(() => {
    void (async () => {
      const loaded = await loadStreak();
      const settled = settle(loaded, today);
      setStreak(settled.state);
      if (settled.freezesSpent > 0 || settled.state.settledThrough !== loaded.settledThrough) {
        await saveStreak(settled.state);
      }
    })();
  }, [today]);

  // -- the setup flow: picker -> setup (crop folded in) -> playConfig ---------

  const handlePhotoChosen = useCallback(async (choice: PhotoChoice, origin: 'library' | 'setup' = 'setup'): Promise<void> => {
    photoPickOrigin.current = origin;
    // Set before any await, so the reassurance is on screen from the moment
    // the file lands rather than from when the decoder gets going.
    setSetupPhase((prev) => {
      if (prev.kind === 'configuring') prev.source.close();
      return { kind: 'picker', error: null, busy: true };
    });
    if (choice.kind === 'upload') setAnnouncement('Getting your photo ready…');
    try {
      const photoId = choice.kind === 'curated' ? choice.id : null;
      const bitmap =
        choice.kind === 'curated' ? await renderCuratedPhoto(choice.id) : await decodeUpload(choice.file);
      // A previous round trip through setup (picker -> setup -> picker ->
      // pick again) would otherwise leak that bitmap's off-heap backing store —
      // GC does not reliably reclaim ImageBitmaps promptly. `onBack` already
      // closes it on the normal path; this is the defensive twin.
      setSetupPhase((prev) => {
        if (prev.kind === 'configuring') prev.source.close();
        return { kind: 'configuring', source: bitmap, photoId };
      });
      setAnnouncement('');
      if (photoPickOrigin.current === 'library') setScreen('setup');
    } catch (error) {
      const message =
        error instanceof Error && error.message === HEIC_MESSAGE
          ? HEIC_MESSAGE
          : 'Could not read that file. Try another photo.';
      setSetupPhase((prev) => {
        if (prev.kind === 'configuring') prev.source.close();
        return { kind: 'picker', error: message };
      });
      setAnnouncement(message);
    }
  }, []);

  const handleSetupConfirm = useCallback(
    ({ source, seed, puzzleId, config }: PuzzleSetupResult): void => {
      if (setupPhase.kind !== 'configuring') return;
      // `source` is a fresh bitmap `finishCrop` produced, never the uncropped
      // original — which nothing needs past this point, so it is released here
      // and the phase reset in the same batch: a frame holding a closed bitmap
      // in `configuring` would render `PuzzleSetup` on it and throw.
      const { photoId } = setupPhase;
      setupPhase.source.close();
      setSetupPhase({ kind: 'picker', error: null });
      setRestoreSnapshot(null);
      photoSavedRef.current = false;
      setDailyResult(null);
      const nextAssists: PuzzleAssists = {
        ...config.assists,
        // Review #7: on phone (compact), reference image starts closed (one tap to peek).
        referencePanelOpen: docked ? config.assists.referencePanelOpen : false,
      };
      setLiveAssists(nextAssists);
      setLiveDifficulty(config.difficulty);
      setPlayConfig({ source, seed, puzzleId, photoId, ...config, assists: nextAssists });
      originScreen.current = 'setup';
      setScreen('playing');
    },
    [setupPhase, docked],
  );

  // -- the library -----------------------------------------------------------

  const handleOpenLibraryEntry = useCallback(
    async (puzzleId: string): Promise<void> => {
      const entry = libraryEntries.find((e) => e.puzzleId === puzzleId);
      if (!entry) return;
      // A fresh working copy from the stored blob — the original was
      // transferred to the cutter worker and detached long ago.
      const bitmap = await loadPhoto(puzzleId);
      // Comfort is one app-wide flag (Review #5): the global preference wins
      // over whatever this puzzle was saved with, so `--touch-min` and the
      // runtime's snap floor, damping and light never disagree.
      const assists: PuzzleAssists = { ...entry.snapshot.assists, comfort: comfortMode };
      const difficulty = floorDifficulty(entry.snapshot.difficulty, assists.comfort);
      setRestoreSnapshot(entry.snapshot);
      setLiveAssists(assists);
      setLiveDifficulty(difficulty);
      setDailyResult(null);
      useChrome.getState().setLens(entry.snapshot.tray.lens, entry.snapshot.tray.lensArg);
      // Already stored — never rewrite it.
      photoSavedRef.current = true;
      // A daily opened from a library card still belongs to the library.
      if (originScreen.current !== 'daily') originScreen.current = 'library';
      setPlayConfig({
        source: bitmap,
        seed: entry.snapshot.seed,
        puzzleId,
        // Snapshots saved before modernize phase b carry no photo id; a resumed
        // daily still recovers it from the date at card time (`buildCardMeta`).
        photoId: entry.snapshot.photoId ?? null,
        targetCount: entry.snapshot.targetCount,
        mode: entry.snapshot.mode,
        rotation: entry.snapshot.rotation,
        difficulty,
        assists,
      });
      setScreen('playing');
    },
    [libraryEntries, comfortMode],
  );

  // -- the daily -------------------------------------------------------------

  const daily = useMemo(() => dailyFor(today), [today]);

  /**
   * Straight from the hub onto a board: no picker, no crop, no setup screen.
   * Resumes an in-progress daily when one is saved, exactly as a library card
   * does, because a daily *is* a library entry — same stores, same
   * `Board.restore`, same snapshot.
   */
  const handleStartDaily = useCallback(async (): Promise<void> => {
    const existing = libraryEntries.find((entry) => entry.puzzleId === daily.puzzleId);
    originScreen.current = 'daily';

    if (existing) {
      await handleOpenLibraryEntry(daily.puzzleId);
      return;
    }

    const source = await renderCuratedPhoto(daily.photoId);
    setRestoreSnapshot(null);
    photoSavedRef.current = false;
    setDailyResult(null);
    const assists: PuzzleAssists = {
      ...DAILY_CONFIG.assists,
      comfort: comfortMode,
      referencePanelOpen: docked ? DAILY_CONFIG.assists.referencePanelOpen : false,
    };
    const difficulty = floorDifficulty(DAILY_CONFIG.difficulty, comfortMode);
    setLiveAssists(assists);
    setLiveDifficulty(difficulty);
    setPlayConfig({
      source,
      seed: daily.seed,
      puzzleId: daily.puzzleId,
      photoId: daily.photoId,
      targetCount: daily.targetCount,
      mode: DAILY_CONFIG.mode,
      rotation: DAILY_CONFIG.rotation,
      difficulty,
      assists,
    });
    setScreen('playing');
  }, [daily, libraryEntries, handleOpenLibraryEntry, comfortMode, docked]);

  const handleRepair = useCallback((): void => {
    const repaired = repairStreak(streak, today);
    setStreak(repaired);
    void saveStreak(repaired);
  }, [streak, today]);

  // -- autosave --------------------------------------------------------------

  const handleAutosave = useCallback(
    async (rt: PlayRuntime, canvas: HTMLCanvasElement | OffscreenCanvas): Promise<void> => {
      const chromeState = useChrome.getState();
      const snapshot = rt.snapshot({
        lens: chromeState.lens,
        lensArg: chromeState.lensArg,
        scroll: trayScrollRef.current,
      });
      if (!snapshot) return;

      const thumbnailBlob = await captureThumbnail(canvas);
      await saveLibraryEntry({
        puzzleId: snapshot.puzzleId,
        snapshot,
        thumbnailBlob,
        updatedAt: snapshot.updatedAt,
      });
    },
    [],
  );

  // -- pause, restart, leave, completion --------------------------------------

  const handleRestart = useCallback(async (): Promise<void> => {
    if (!playConfig) return;
    setPauseOpen(false);
    // A *fresh* source bitmap, decoded from the stored photo. The one in
    // `playConfig` was transferred to the cutter worker on the first start
    // and is detached — reusing it makes the second cut fail outright.
    await photoWrite.current;
    const source = await loadPhoto(playConfig.puzzleId);
    setRestoreSnapshot(null);
    setPlayConfig({ ...playConfig, source });
    setRestartKey((k) => k + 1);
  }, [playConfig]);

  const handleLeave = useCallback(async (): Promise<void> => {
    // One last save through the machinery `visibilitychange` already uses,
    // then wait for it — otherwise the card the player is about to see was
    // read out of IndexedDB before this write landed in it.
    runtime.current?.interrupt();
    // Batched together, for the same reason `handleDone` batches: a frame in
    // which `playConfig` is null and `setupPhase` still holds a detached
    // source would render `PuzzleSetup` and throw.
    setPauseOpen(false);
    setSetupPhase({ kind: 'picker', error: null });
    setScreen(originScreen.current === 'daily' ? 'daily' : 'library');
    setPlayConfig(null);
    await saveInFlight.current.catch(() => {});
    setLibraryEntries(await listLibrary());
  }, []);

  const handleAgainHarder = useCallback(async (): Promise<void> => {
    if (!playConfig) return;
    const next = nextHarderCount(playConfig.targetCount);
    if (next === null) return;
    // A genuinely new puzzle instance, so a new id and a new seed — the same
    // photo cut again, differently.
    const newPuzzleId = crypto.randomUUID();
    await photoWrite.current;
    const bitmap = await loadPhoto(playConfig.puzzleId);
    const seed = seedFromPuzzleId(newPuzzleId);
    await saveInFlight.current;
    await deleteLibraryEntry(playConfig.puzzleId);
    setRestoreSnapshot(null);
    photoSavedRef.current = false;
    setDailyResult(null);
    recordedDaily.current = null;
    // Drop the finished puzzle's card so the next completion cannot flash it.
    setCardBlob(null);
    setCardMeta(null);
    composedFor.current = null;
    setPlayConfig({
      source: bitmap,
      seed,
      puzzleId: newPuzzleId,
      photoId: playConfig.photoId,
      targetCount: next,
      mode: playConfig.mode,
      rotation: playConfig.rotation,
      difficulty: playConfig.difficulty,
      assists: playConfig.assists,
    });
  }, [playConfig]);

  /**
   * §C: a fresh decode of the source photo for the box-lid reference panel.
   * Never `playConfig.source` — that bitmap is handed to the cutter worker
   * and detached before `start()` runs (see the photo-save effect below),
   * so by the time a puzzle is playable it is unusable. `photoWrite.current`
   * is the in-flight, fire-and-forget `savePhoto` write kicked off once per
   * puzzle; awaiting it first is what makes `loadPhoto` reliable instead of
   * racing an IndexedDB row that may not exist yet on a freshly started
   * puzzle. Memoized on `puzzleId` alone — `ReferencePanel`'s effect depends
   * on this function's identity, and `App` re-renders far more often than
   * the puzzle changes.
   */
  const loadReferenceBitmap = useCallback((): Promise<ImageBitmap> => {
    const puzzleId = playConfig!.puzzleId;
    return photoWrite.current.then(() => loadPhoto(puzzleId));
  }, [playConfig?.puzzleId]);

  const handleReferenceToggle = useCallback((): void => {
    const assists = liveAssists ?? playConfig?.assists;
    if (!assists) return;
    const next = { ...assists, referencePanelOpen: !assists.referencePanelOpen };
    setLiveAssists(next);
    runtime.current?.setAssists(next);
  }, [liveAssists, playConfig?.assists]);

  /**
   * The completion card's meta, assembled from the frozen run numbers and the
   * photo. A daily saved before snapshots carried `photoId` recovers it from
   * its own date (`photoIdOf`), so §15 attribution names the right photo.
   */
  const buildCardMeta = useCallback((): CardMeta | null => {
    if (!playConfig) return null;
    const photoId = photoIdOf(playConfig.puzzleId, playConfig.photoId);
    const curated = photoId ? curatedPhotoById(photoId) : undefined;
    return {
      title: curated?.name ?? 'Your photo',
      elapsedMs: summary.elapsedMs,
      pieceCount: summary.total,
      mode: playConfig.mode,
      cleanRun: summary.cleanRun,
      attribution: curated?.licence.attribution ?? null,
      dateLabel: cardDateLabel(Date.now()),
    };
  }, [playConfig, summary.elapsedMs, summary.total, summary.cleanRun]);

  /**
   * §15: record the finish, then remove the in-progress entry — in that order,
   * so a crash between them loses nothing. The wall reads `completions`; the
   * library holds in-progress puzzles only. The `saveInFlight` wait is the same
   * race guard the old delete-only path carried: an autosave overtaking the
   * delete would resurrect the entry.
   */
  const commitCompletion = useCallback(async (): Promise<void> => {
    if (!playConfig) return;
    const rt = runtime.current;
    await saveInFlight.current.catch(() => {});
    if (rt) {
      const photoId = photoIdOf(playConfig.puzzleId, playConfig.photoId);
      const curated = photoId ? curatedPhotoById(photoId) : undefined;
      await waitForSettled(rt);
      const thumbnailBlob = await captureThumbnail(rt.boardCanvas());
      await saveCompletion({
        puzzleId: playConfig.puzzleId,
        photoId,
        thumbnailBlob,
        elapsedMs: summary.elapsedMs,
        pieceCount: summary.total,
        mode: playConfig.mode,
        cleanRun: summary.cleanRun,
        completedAt: Date.now(),
        attribution: curated?.licence.attribution ?? null,
      });
    }
    await deleteLibraryEntry(playConfig.puzzleId);
    // Today's Done hero and collection card read `completions` straight away,
    // not only after the Collection tab next refreshes it (modernize §4).
    setCompletions(await listCompletions());
    // §16: finishing the guided twelve is a real completion, so it earns the
    // same "never taught again" write every skip already gets — one gate,
    // covers every action this card offers (Done, New puzzle, or the
    // first-run-only pair below).
    if (playConfig.puzzleId === FIRST_RUN_PUZZLE_ID) void markFirstRunDone();
  }, [playConfig, summary.elapsedMs, summary.total, summary.cleanRun]);

  const clearCard = useCallback((): void => {
    setCardBlob(null);
    setCardMeta(null);
    composedFor.current = null;
  }, []);

  const handleDone = useCallback(async (): Promise<void> => {
    if (!playConfig) return;
    await commitCompletion();
    const entries = await listLibrary();

    // Every await is done, so these commit in one batch. That matters:
    // clearing `playConfig` while `setupPhase` was still `'configuring'`
    // renders `PuzzleSetup` for one frame against a source bitmap the cutter
    // worker detached long ago, and it throws on the spot.
    clearCard();
    setSetupPhase({ kind: 'picker', error: null });
    setLibraryEntries(entries);
    setScreen(
      originScreen.current === 'daily' ? 'daily' : entries.length > 0 ? 'library' : 'setup',
    );
    setPlayConfig(null);
  }, [playConfig, commitCompletion, clearCard]);

  /** Record the finish, then head straight to the picker for a fresh photo. */
  const handleNewPuzzle = useCallback(async (): Promise<void> => {
    if (!playConfig) return;
    await commitCompletion();
    setLibraryEntries(await listLibrary());
    clearCard();
    setSetupPhase({ kind: 'picker', error: null });
    setScreen('setup');
    setPlayConfig(null);
  }, [playConfig, commitCompletion, clearCard]);

  /** §16's primary next step: record the finish, then straight to a real photo. */
  const handleFirstRunOwnPhoto = handleNewPuzzle;

  /**
   * §16's secondary next step: record the finish, then straight into today's
   * puzzle. Never the "resume an existing daily" branch `handleStartDaily`
   * also carries — the guided twelve is, by construction, the only puzzle
   * that has ever existed in this profile, so today's daily cannot already
   * have a library entry yet.
   */
  const handleFirstRunDaily = useCallback(async (): Promise<void> => {
    if (!playConfig) return;
    await commitCompletion();
    const source = await renderCuratedPhoto(daily.photoId);
    const entries = await listLibrary();
    originScreen.current = 'daily';
    setRestoreSnapshot(null);
    photoSavedRef.current = false;
    setDailyResult(null);
    clearCard();
    setLibraryEntries(entries);
    const assists: PuzzleAssists = {
      ...DAILY_CONFIG.assists,
      comfort: comfortMode,
      referencePanelOpen: docked ? DAILY_CONFIG.assists.referencePanelOpen : false,
    };
    const difficulty = floorDifficulty(DAILY_CONFIG.difficulty, comfortMode);
    setLiveAssists(assists);
    setLiveDifficulty(difficulty);
    setPlayConfig({
      source,
      seed: daily.seed,
      puzzleId: daily.puzzleId,
      photoId: daily.photoId,
      targetCount: daily.targetCount,
      mode: DAILY_CONFIG.mode,
      rotation: DAILY_CONFIG.rotation,
      difficulty,
      assists,
    });
    setScreen('playing');
  }, [playConfig, commitCompletion, clearCard, daily, comfortMode, docked]);

  const openCollection = useCallback(async (): Promise<void> => {
    setCompletions(await listCompletions());
    setScreen('wall');
  }, []);

  // -- the runtime, mounted once the crop is confirmed -------------------------

  useEffect(() => {
    const container = boardRef.current;
    if (!container || !playConfig) return;

    let instance: PlayRuntime | null = null;

    instance = new PlayRuntime({
      container,
      source: playConfig.source,
      seed: playConfig.seed,
      puzzleId: playConfig.puzzleId,
      photoId: playConfig.photoId,
      targetCount: playConfig.targetCount,
      difficulty: playConfig.difficulty,
      rotation: playConfig.rotation,
      mode: playConfig.mode,
      assists: playConfig.assists,
      ...(playConfig.startInTray !== undefined ? { startInTray: playConfig.startInTray } : {}),
      reducedMotion,
      soundEnabled,
      ...(restoreSnapshot ? { restore: { snapshot: restoreSnapshot } } : {}),
      onSave: (rt, canvas) => {
        saveInFlight.current = handleAutosave(rt, canvas);
        void saveInFlight.current;
      },
      isOverTray: (client) => overTray.current(client),
      isOverShelf: (client) => overShelf.current(client),
      chipPx: CHIP_CELL_PX,
      onDragStateChange: (isDragging) => {
        // §06: dragging a piece out auto-collapses the sheet to peek and
        // re-expands on release, so the mat is never obscured mid-drag.
        const store = useChrome.getState();
        if (isDragging) store.collapseForDrag();
        else store.restoreAfterDrag();
        setDragging(isDragging);
      },
      notify: setSummary,
    });

    runtime.current = instance;
    updateInsets();

    // **Before** `start()`, which hands `source` to the cutter worker and
    // detaches it on this thread — a copy taken after that point throws, and
    // the library entry would be left with no photo to reopen from. Written
    // exactly once per puzzle: the photo never changes, only the board does.
    if (!photoSavedRef.current) {
      photoSavedRef.current = true;
      const puzzleId = playConfig.puzzleId;
      const offscreen = new OffscreenCanvas(playConfig.source.width, playConfig.source.height);
      offscreen.getContext('2d')?.drawImage(playConfig.source, 0, 0);
      photoWrite.current = offscreen
        .convertToBlob({ type: 'image/jpeg', quality: 0.9 })
        .then((blob) => savePhoto(puzzleId, blob));
      void photoWrite.current;
    }

    void instance.start();

    // §08: unlock the audio context on the first deliberate tap after the
    // board exists, and never before — iOS leaves it suspended otherwise and
    // the first snap of the session is silent. Registered here rather than
    // in a mount-time effect: the picker/crop screens render before
    // `playConfig` is set and before `instance` exists, so a listener
    // registered on the app's first mount would fire on the picker's first
    // tap, no-op through the optional chain (`runtime.current` still null),
    // and remove itself — permanently losing the unlock for the whole
    // session. Tying registration to this effect means the listener is only
    // ever added once a real runtime exists to unlock, added at most once
    // per mounted instance, and always torn down alongside it, so remount
    // cycles cannot accumulate duplicate listeners.
    const unlock = (): void => {
      instance?.unlockAudio();
      window.removeEventListener('pointerdown', unlock);
    };
    window.addEventListener('pointerdown', unlock);

    return () => {
      window.removeEventListener('pointerdown', unlock);
      instance?.destroy();
      runtime.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `updateInsets`
    // is called for its side effect on the runtime it just created, not
    // watched for change here; see the original comment this replaces.
  }, [playConfig, restartKey]);

  // Compose the Puzzle Card once, when a puzzle completes. Guarded by a ref so
  // a re-render cannot recompose it — the same shape `recordedDaily` uses. The
  // card is drawn from the completed board canvas (§11), not the source photo.
  useEffect(() => {
    if (summary.status !== 'complete' || !playConfig) return;
    if (composedFor.current === playConfig.puzzleId) return;
    const rt = runtime.current;
    if (!rt) return;
    const meta = buildCardMeta();
    if (!meta) return;
    composedFor.current = playConfig.puzzleId;
    let cancelled = false;
    void (async () => {
      // Fonts first: `ctx.font` falls back silently if the webfont has not
      // arrived, and a card in the wrong typeface is a defect nothing reports.
      await document.fonts.ready;
      // And the board itself: a piece that just completed the puzzle is still
      // mid-spring on the dynamic layer for ~120ms, absent from the static
      // layer this reads from. See `waitForSettled`.
      await waitForSettled(rt);
      if (cancelled) return;
      const blob = await composeCard(rt.boardCanvas(), meta);
      if (cancelled) return;
      setCardBlob(blob);
      setCardMeta(meta);
    })();
    return () => {
      cancelled = true;
    };
  }, [summary.status, playConfig, buildCardMeta]);

  // The dock's inner edge changes the board's viewport, and a window resize
  // event never fires for it. Without this the camera silently stops matching
  // the canvas and every hit test lands in the wrong place.
  //
  // The same observer also drives `setTrayInsets`, watching the tray's own root
  // alongside the board: the docked tray is a flex sibling and its width is
  // already out of the board container, so it contributes nothing; the iPhone
  // sheet is a fixed overlay whose *height* changes with every detent drag, and
  // that never touches the board container's size at all. Left at the default
  // zero, `safeWorldRect()` would deal every pulled-out piece behind the sheet,
  // where a drop returns it straight to the tray.
  // `playConfig` is in the dependency array (even though the effect body
  // never reads it) because the board `<div ref={boardRef}>` does not exist
  // in the DOM until `playConfig` is set — on first mount `container` is
  // null and the effect bails without ever creating the observer. Neither
  // `docked` nor `updateInsets` changes on the picker->crop->playing
  // transition, so without `playConfig` here React would never re-run this
  // effect and the observer would never attach at all.
  useEffect(() => {
    const container = boardRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      runtime.current?.resize();
      updateInsets();
      // The sheet is still moving toward a new detent; wait for it to rest.
      if (refitPending.current) scheduleRefit();
    });
    observer.observe(container);
    if (trayRef.current) observer.observe(trayRef.current);
    updateInsets();
    return () => observer.disconnect();
  }, [docked, updateInsets, playConfig]);

  // §05: `interrupted` is a first-class state, not an error path.
  useEffect(() => {
    const onHidden = (): void => {
      if (document.visibilityState === 'hidden') runtime.current?.interrupt();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, []);

  // Keep the chrome store in step with the runtime, and only when it changes.
  useEffect(() => {
    useChrome.getState().setStatus(summary.status);
    useChrome.getState().setCut(summary.cut);
    useChrome.getState().setProgress(summary.placed, summary.total);
    useChrome.getState().setRegionUnlocked(summary.regionUnlocked);
    // `pinned` lives on `TrayModel`, not on `summary` — `trayRevision` is what
    // says "read it again", the same signal the tray view below already keys on.
    useChrome.getState().setShelf(runtime.current?.tray?.pinned ?? []);
  }, [summary]);

  // The streak is credited at the moment of completion, not on "Done": a
  // player who finishes and then backgrounds the tab has still played today.
  // Guarded by a ref rather than by state so a re-render cannot double-count.
  useEffect(() => {
    if (summary.status !== 'complete') return;
    const puzzleId = playConfig?.puzzleId;
    if (!puzzleId || !isDailyPuzzleId(puzzleId)) return;
    if (recordedDaily.current === puzzleId) return;
    recordedDaily.current = puzzleId;

    const dateKey = puzzleId.slice('daily-'.length);
    const result = recordCompletion(streak, dateKey);
    if (result.alreadyDone) return;
    setStreak(result.state);
    void saveStreak(result.state);
    setDailyResult({ streak: result.streak, freezeEarned: result.freezeEarned });
  }, [summary.status, playConfig, streak]);

  // §13: the extracted accent replaces the fallback wherever chrome reads
  // `var(--accent)`/`var(--color-accent)`. Set on the root rather than baked
  // into `theme.css`'s `@theme` block, which is a build-time constant — this
  // is the one place the token set is genuinely per-puzzle.
  useEffect(() => {
    const root = document.documentElement.style;
    root.setProperty('--accent', summary.accent.accent);
    root.setProperty('--color-accent', summary.accent.accent);
    root.setProperty('--color-accent-bloom', summary.accent.accentBloom);
    root.setProperty('--color-accent-tray', summary.accent.accentTray);
  }, [summary.accent]);

  // Announce completion, discrete snap counts, and FirstRun beats politely for screen readers (Review #8).
  const prevPlacedAnnounced = useRef(0);
  useEffect(() => {
    if (summary.status !== 'playing') {
      prevPlacedAnnounced.current = summary.placed;
      return;
    }
    if (summary.placed > prevPlacedAnnounced.current && summary.total > 0) {
      setAnnouncement(`${summary.placed} of ${summary.total} pieces placed.`);
    }
    prevPlacedAnnounced.current = summary.placed;
  }, [summary.status, summary.placed, summary.total]);

  useEffect(() => {
    if (summary.status === 'complete' && playConfig) {
      setAnnouncement(`Puzzle complete: ${summary.total} pieces placed.`);
    }
  }, [summary.status, summary.total, playConfig]);

  // §C Track 3 / Review #5: Comfort mode applies app-wide (`data-comfort` on
  // both `:root` and the top-level React container so every screen and overlay
  // gets 60pt `--touch-min` targets).
  useEffect(() => {
    document.documentElement.toggleAttribute('data-comfort', comfortMode);
  }, [comfortMode]);

  // -- the tray --------------------------------------------------------------

  const tray = runtime.current?.tray ?? null;
  const session = runtime.current?.session ?? null;

  const view = useMemo(() => {
    if (!tray) {
      return { ids: [] as PieceId[], counts: new Map<Lens, { count: number; enabled: boolean }>() };
    }
    const region = runtime.current?.visibleRegion() ?? null;
    return {
      ids: tray.visible(chrome.lens, chrome.lensArg, region),
      counts: new Map(
        tray.lensCounts(region).map((entry) => [entry.lens, entry] as const),
      ),
    };
    // `trayRevision` and `regionRevision` are the runtime saying "this answer is
    // stale now" — they are the whole subscription, and neither ticks per frame.
  }, [tray, chrome.lens, chrome.lensArg, summary.trayRevision, summary.regionRevision]);

  const binCount = useCallback(
    (bin: number) => tray?.binCount(bin, runtime.current?.visibleRegion() ?? null) ?? 0,
    [tray, summary.trayRevision, summary.regionRevision],
  );

  // A tap on a group's label chip opens the rename form. The chip lives on
  // canvas — `groupChipAt` is the first non-piece hit target in the app — so a
  // tap has to be told apart from the start of a drag or a camera pan by hand,
  // with the same 6px threshold `PointerMachine` and `TrayDrag` both use.
  // Checked only on `pointerup`, a discrete event: `groupChipAt` rebuilds the
  // scene, and calling it from `pointermove` would double that cost against the
  // 250-piece/60fps budget every frame of every gesture on the board.
  const groupTapOrigin = useRef<{ x: number; y: number } | null>(null);

  // A blank frame while the one IndexedDB read resolves.
  if (screen === 'checking') return <div className="h-full w-full bg-[var(--mat-void)]" />;

  const streakCount = streakLength(streak, today);
  const streakTone: StreakTone =
    streak.completed.length === 0
      ? 'none'
      : streakCount === 0
        ? 'broken'
        : isDone(streak, today)
          ? 'alive'
          : 'at-risk';

  const startNewPuzzle = (): void => {
    pickerInitialSource.current = 'curated';
    originScreen.current = 'setup';
    setSetupPhase({ kind: 'picker', error: null });
    setScreen('setup');
  };

  // v2 spec §3: the three tabs and the daily hub share one shell. Setup, play,
  // the first run and the card all render outside it, so the bar is hidden
  // there by construction and switching tabs never touches `PlayRuntime`.
  const activeTab = tabOf(screen);
  if (activeTab) {
    lastTabScreen.current = screen;
    // Today's daily is offered on the hub, not as a library card — one puzzle,
    // one place to start it. Yesterday's unfinished daily is no longer
    // "today's" and shows as an ordinary card, so nothing is deleted for this.
    const shelved = libraryEntries.filter((entry) => entry.puzzleId !== dailyPuzzleId(today));
    const doneToday = isDone(streak, today);

    let body: React.ReactElement;
    if (screen === 'daily') {
      const todaysEntry = libraryEntries.find((entry) => entry.puzzleId === daily.puzzleId);
      const currentMonthKey = monthKeyOf(today);
      const viewMonthKey = calendarMonth <= currentMonthKey ? calendarMonth : currentMonthKey;
      const monthLabel = new Date(`${viewMonthKey}-01T00:00:00`).toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      });
      body = (
        <DailyHub
          daily={daily}
          dateLabel={new Date(`${today}T00:00:00`).toLocaleDateString(undefined, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
          monthLabel={monthLabel}
          streak={streakCount}
          previousStreak={streakTone === 'broken' ? previousStreakLength(streak) : 0}
          freezes={streak.freezes}
          tone={streakTone}
          pips={weekPips(streak, today)}
          grid={monthGrid(streak, viewMonthKey, today)}
          onPrevMonth={() => setCalendarMonth((m) => shiftMonthKey(m, -1))}
          onNextMonth={() =>
            setCalendarMonth((m) => {
              const next = shiftMonthKey(m, 1);
              return next <= currentMonthKey ? next : currentMonthKey;
            })
          }
          canNextMonth={viewMonthKey < currentMonthKey}
          progress={
            todaysEntry
              ? { placed: todaysEntry.snapshot.placed, total: todaysEntry.snapshot.total }
              : null
          }
          progressThumbnail={todaysEntry?.thumbnailBlob ?? null}
          doneToday={doneToday}
          canRepair={canRepairStreak(streak, today)}
          onRepair={handleRepair}
          onStart={() => {
            void handleStartDaily();
          }}
          onBack={() => setScreen('home')}
        />
      );
    } else if (screen === 'wall') {
      body = <CollectionWall entries={completions} />;
    } else if (screen === 'library') {
      body = (
        <Library
          entries={shelved}
          onOpen={(puzzleId) => {
            void handleOpenLibraryEntry(puzzleId);
          }}
          onNewPuzzle={startNewPuzzle}
          onPhotoChosen={(choice) => {
            void handlePhotoChosen(choice, 'library');
          }}
          uploadBusy={setupPhase.kind === 'picker' && (setupPhase.busy ?? false)}
          uploadError={setupPhase.kind === 'picker' ? setupPhase.error : null}
        />
      );
    } else {
      // Most recent first (the library store already sorts; re-sorted so the
      // order never depends on that). Today's daily is the hero, never a card.
      const continuing = [...shelved]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((entry) => ({
          puzzleId: entry.puzzleId,
          title: puzzleTitle(entry.puzzleId, entry.snapshot.photoId),
          placed: entry.snapshot.placed,
          total: entry.snapshot.total,
          thumbnailBlob: entry.thumbnailBlob,
        }));
      const todaysEntry = libraryEntries.find((entry) => entry.puzzleId === daily.puzzleId);
      const doneRecord = completions.find((r) => r.puzzleId === daily.puzzleId) ?? null;
      body = (
        <Today
          dateLabel={new Date(`${today}T00:00:00`).toLocaleDateString(undefined, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          })}
          daily={{
            title: curatedPhotoById(daily.photoId)?.name ?? 'Today’s photo',
            photoUrl: curatedPhotoUrl(daily.photoId) ?? '',
          }}
          hero={heroModel({
            doneToday,
            progress: todaysEntry
              ? { placed: todaysEntry.snapshot.placed, total: todaysEntry.snapshot.total }
              : null,
            record: doneRecord,
            pieceCount: daily.targetCount,
            hintsIncluded: hintsAvailable(0, DAILY_CONFIG.mode),
            resetsInMs: msUntilNextLocalMidnight(new Date()),
          })}
          heroThumbnail={todaysEntry?.thumbnailBlob ?? null}
          doneRecord={doneRecord}
          continuing={continuing}
          streak={{
            ...streakModel(streakTone, streakCount, streak.freezes),
            pips: weekPips(streak, today),
            today,
          }}
          collection={collectionSummary(completions)}
          onPlayDaily={() => {
            void handleStartDaily();
          }}
          onOpenDaily={() => setScreen('daily')}
          onContinue={(puzzleId) => {
            void handleOpenLibraryEntry(puzzleId);
          }}
          onNewPuzzle={startNewPuzzle}
          onAllPuzzles={() => setScreen('library')}
          onOpenCollection={() => {
            void openCollection();
          }}
          onSettings={() => setSettingsOpen(true)}
        />
      );
    }

    return (
      <div className="h-full w-full" data-comfort={comfortMode ? '' : undefined}>
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </div>
        <Shell
          activeTab={activeTab}
          todayBadge={!doneToday}
          onSelectTab={(tab) => {
            if (tab === 'collection') void openCollection();
            else setScreen(TAB_SCREEN[tab]);
          }}
          accent={accentFromDominant(curatedPhotoById(daily.photoId)?.dominant ?? [])}
          settings={{
            open: settingsOpen,
            onClose: () => setSettingsOpen(false),
            traySide: chrome.traySide,
            onTraySide: (side) => {
              chrome.setTraySide(side);
              void saveTraySide(side);
            },
            comfortMode,
            onComfortMode: setGlobalComfort,
            soundEnabled,
            onSoundChange: (enabled) => {
              setSoundEnabled(enabled);
              void saveSoundEnabled(enabled);
              runtime.current?.setSoundEnabled(enabled);
            },
            showTraySide: docked,
          }}
        >
          {body}
        </Shell>
      </div>
    );
  }

  if (!playConfig) {
    if (setupPhase.kind === 'picker') {
      return (
        <div className="h-full w-full" data-comfort={comfortMode ? '' : undefined}>
          <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {announcement}
          </div>
          <PhotoPicker
            onPhotoChosen={(choice) => {
              void handlePhotoChosen(choice, 'setup');
            }}
            error={setupPhase.error}
            busy={setupPhase.busy ?? false}
            initialSource={pickerInitialSource.current}
            onBack={() => setScreen(lastTabScreen.current)}
          />
        </div>
      );
    }
    return (
      <div className="h-full w-full" data-comfort={comfortMode ? '' : undefined}>
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </div>
        <PuzzleSetup
          source={setupPhase.source}
          comfortMode={comfortMode}
          onComfortMode={setGlobalComfort}
          onConfirm={handleSetupConfirm}
          onBack={() =>
            setSetupPhase((prev) => {
              // Leaving setup for a different photo — the one it was framing is
              // no longer needed.
              if (prev.kind === 'configuring') prev.source.close();
              return { kind: 'picker', error: null };
            })
          }
        />
      </div>
    );
  }

  return (
    <div className="h-full w-full" data-comfort={comfortMode ? '' : undefined}>
    <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </div>
    <PlayScreen
      reversed={docked && chrome.traySide === 'left'}
      /* The canvas layers live in here and React never touches them again. */
      board={
        <div
          ref={boardRef}
          className="absolute inset-0"
          style={{ touchAction: 'none' }}
          onPointerDown={(event) => {
            groupTapOrigin.current = { x: event.clientX, y: event.clientY };
          }}
          onPointerUp={(event) => {
            const origin = groupTapOrigin.current;
            groupTapOrigin.current = null;
            if (!origin) return;
            const dx = event.clientX - origin.x;
            const dy = event.clientY - origin.y;
            if (Math.hypot(dx, dy) >= MOVE_THRESHOLD_PX) return;

            const rect = boardRef.current?.getBoundingClientRect();
            if (!rect) return;
            const id = runtime.current?.groupChipAt({
              x: event.clientX - rect.left,
              y: event.clientY - rect.top,
            });
            if (id !== null && id !== undefined) setRenaming(id);
          }}
        />
      }
      header={summary.status === 'complete' ? (
          cardBlob && cardMeta ? (
            <CompletionCard
              meta={cardMeta}
              cardBlob={cardBlob}
              canGoHarder={nextHarderCount(playConfig.targetCount) !== null}
              nextCount={nextHarderCount(playConfig.targetCount)}
              {...(isDailyPuzzleId(playConfig.puzzleId) && dailyResult
                ? { daily: dailyResult }
                : {})}
              {...(playConfig.puzzleId === FIRST_RUN_PUZZLE_ID
                ? {
                    firstRun: {
                      onOwnPhoto: () => {
                        void handleFirstRunOwnPhoto();
                      },
                      onDaily: () => {
                        void handleFirstRunDaily();
                      },
                    },
                  }
                : {})}
              onAgainHarder={() => {
                void handleAgainHarder();
              }}
              onDone={() => {
                void handleDone();
              }}
              onNewPuzzle={() => {
                void handleNewPuzzle();
              }}
            />
          ) : null
        ) : (
          <TopBar
            rootRef={topBarRef}
            title={puzzleTitle(playConfig.puzzleId, playConfig.photoId)}
            status={summary.status}
            placed={summary.placed}
            total={summary.total}
            cut={summary.cut}
            leadingAction={
              screen === 'first-run' ? (
                <button
                  type="button"
                  aria-label="Skip"
                  onClick={handleFirstRunSkip}
                  className="touch-target pointer-events-auto mr-1 min-h-[var(--touch-min)] shrink-0 rounded-[var(--radius-pill)] border border-[var(--edge-hair-light)] bg-[var(--mat-raised)] px-3 text-2 text-[var(--ink-primary)] hover:bg-[var(--mat-deep)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  Skip
                </button>
              ) : undefined
            }
            onFit={() => runtime.current?.fit()}
            onZoom={(factor) => runtime.current?.zoomBy(factor)}
            onPause={() => setPauseOpen(true)}
          />
        )}
      hint={summary.status === 'playing' && (
          <HintButton
            hasTarget={summary.hintTarget !== null}
            count={summary.hintsLeft}
            onFire={(tier) => {
              const fired = runtime.current?.fireHint(tier) ?? false;
              if (fired) setAnnouncement('Hint shown.');
              return fired;
            }}
            corner={docked && chrome.traySide === 'left' ? 'left' : 'right'}
          />
        )}
      overlays={
        <>
        {renaming !== null && (
          <form
            className="absolute left-1/2 top-[64px] flex -translate-x-1/2 gap-[8px] rounded-[8px] border border-[var(--edge-hair)] bg-[var(--mat-felt)] p-[8px]"
            onSubmit={(event) => {
              event.preventDefault();
              const value = new FormData(event.currentTarget).get('label');
              if (typeof value === 'string' && value.trim()) {
                runtime.current?.renameGroup(renaming, value.trim());
              }
              setRenaming(null);
            }}
          >
            <input
              name="label"
              autoFocus
              aria-label="Group name"
              defaultValue={runtime.current?.groupLabel(renaming) ?? ''}
              className="touch-target rounded-[6px] bg-transparent px-[8px] text-2"
              onKeyDown={(event) => {
                if (event.key === 'Escape') setRenaming(null);
              }}
            />
            <button type="submit" className="touch-target px-[12px] text-2">
              Rename
            </button>
          </form>
        )}

        {screen === 'first-run' && summary.status !== 'complete' && (
          <FirstRunOverlay
            beat={firstRunBeat}
            onSkip={handleFirstRunSkip}
            comfort={comfortMode}
            onToggleComfort={() => setGlobalComfort(!comfortMode)}
            showInlineSkip={false}
          />
        )}
        </>
      }
      /* §16: the tray is genuinely not mounted before the reveal beat —
          "slides in on its own" means absent, not collapsed. Ordinary play
          (screen !== 'first-run') is unaffected.

          Also gone once the puzzle is complete: nothing here — the piece
          grid, the lens chips, the box-lid reference panel — is relevant
          once there is nothing left to place, and left mounted it sat
          beside or behind the completion card (docked: a flex sibling
          eating half the screen; phone: the sheet's own overlay), which is
          how the reference thumbnail ended up visible next to "Your photo"
          on the completion screen. */
      tray={summary.status !== 'complete' && (screen !== 'first-run' || trayRevealed) && (
        <Tray
          rootRef={trayRef}
          shelfRef={shelfRef}
          docked={docked}
          side={chrome.traySide}
          width={chrome.trayWidth}
          detent={chrome.detent}
          onWidth={chrome.setTrayWidth}
          onDetent={chrome.setDetent}
          lens={chrome.lens}
          lensArg={chrome.lensArg}
          counts={view.counts}
          bins={tray?.bins ?? []}
          binCount={binCount}
          onPick={(lens, arg) => {
            const nextArg = arg ?? null;
            chrome.setLens(lens, nextArg);
            const nextCount =
              tray?.visible(lens, nextArg, runtime.current?.visibleRegion() ?? null).length ?? 0;
            const label = lens.charAt(0).toUpperCase() + lens.slice(1);
            setAnnouncement(`${label} lens, ${nextCount} ${nextCount === 1 ? 'piece' : 'pieces'}.`);
          }}
          ids={view.ids}
          remaining={summary.total - summary.placed}
          bitmapOf={(id) => runtime.current?.bitmapOf(id) ?? null}
          isEdge={(id) => tray?.isEdge(id) ?? false}
          isOnMat={(id) => session?.locationOf(id) === 'mat'}
          onPullOut={(pieceId, event) => runtime.current?.pullFromTray(pieceId, event) ?? false}
          onLocate={(id) => runtime.current?.locate(id)}
          onKeyboardPullOut={handleKeyboardPullOut}
          onInteract={markFirstRunTrayInteracted}
          dragging={dragging}
          onPullSelection={(pieceIds) => {
            // §06: from `full` the sheet still covers most of the viewport, so
            // `gridLayout` deals the pulled group into whatever thin strip is
            // left. Collapse to peek first, exactly as a chip drag-out already
            // does at `onDragStateChange` above — deliberately without a
            // matching restore, since a selection pull-out has no release
            // moment to hook one to.
            useChrome.getState().collapseForDrag();
            runtime.current?.pullOut(pieceIds);
          }}
          onPinSelected={(pieceIds) => runtime.current?.pinPieces(pieceIds)}
          arriving={summary.arriving}
          onUnpin={(id) => runtime.current?.unpinFromShelf(id)}
          onScroll={(top) => {
            trayScrollRef.current = top;
          }}
          initialScrollTop={restoreSnapshot?.tray.scroll}
          pulseLenses={screen === 'first-run'}
          referenceOpen={(liveAssists ?? playConfig.assists).referencePanelOpen}
          onReferenceToggle={handleReferenceToggle}
          loadReferenceBitmap={loadReferenceBitmap}
        />
      )}
      /* An overlay, never a replacement: the board stays mounted underneath,
          so pausing does not tear down `PlayRuntime` and re-cut on resume. */
      pause={pauseOpen && (
        <PauseSheet
          puzzleId={playConfig.puzzleId}
          onResume={() => setPauseOpen(false)}
          onRestart={() => {
            void handleRestart();
          }}
          onLeave={() => {
            void handleLeave();
          }}
          assists={liveAssists ?? playConfig.assists}
          difficulty={liveDifficulty ?? playConfig.difficulty}
          comfortMode={comfortMode}
          onComfortMode={setGlobalComfort}
          onAssistsChange={(assists) => {
            setLiveAssists(assists);
            runtime.current?.setAssists(assists);
            if (assists.comfort !== comfortMode) {
              setComfortMode(assists.comfort);
              void saveComfortMode(assists.comfort);
              setAnnouncement(assists.comfort ? 'Comfort mode on.' : 'Comfort mode off.');
            }
          }}
          onDifficultyChange={(difficulty) => {
            setLiveDifficulty(difficulty);
            runtime.current?.setDifficulty(difficulty);
          }}
        />
      )}
    />
    </div>
  );
}

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  const shifted = new Date(Date.UTC(year, month - 1 + deltaMonths, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Length of the most recent consecutive streak ending on the last covered day. */
function previousStreakLength(state: StreakState): number {
  const covered = new Set([...state.completed, ...state.frozen]);
  if (covered.size === 0) return 0;
  const last = [...covered].sort().at(-1)!;
  let day = last;
  let count = 0;
  while (covered.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

/** The phone sheet's current height, for the hint button's floor (`HintButton`). */
function setSheetClearance(px: number): void {
  document.documentElement.style.setProperty('--sheet-clearance', `${px}px`);
}
