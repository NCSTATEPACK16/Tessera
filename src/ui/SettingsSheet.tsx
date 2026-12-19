/**
 * The gear on Today opens this (v2 spec §3). Settings is a sheet, not a tab:
 * tabs are peer sections, and this is a handful of preferences. Slice 3 appends
 * the telemetry switch and Send feedback; until then it holds only rows with a
 * real feature behind them — no dead switches (modern-look spec, "don't adopt").
 *
 * "How to play" is a row here rather than a Learn tab: the guided twelve does
 * the teaching, and this is the reminder for someone who skipped it.
 */

import { useEffect, useRef, useState } from 'react';
import { loadComfortMode, saveComfortMode, type TraySide } from '@/persist/prefs';
import { Button, Modal, Segmented, SettingsGroup, SettingsRow, Toggle } from './kit';

export interface SettingsSheetProps {
  open: boolean;
  onClose: () => void;
  traySide: TraySide;
  onTraySide: (side: TraySide) => void;
  /** Global Comfort mode (Review #5). Falls back to IndexedDB directly when not forwarded. */
  comfortMode?: boolean;
  onComfortMode?: (enabled: boolean) => void;
  /** Optional Sound preference toggle when wired to a backing store/runtime. */
  soundEnabled?: boolean;
  onSoundChange?: (enabled: boolean) => void;
  /** Review #5: Tray side does nothing on a phone, so it is not offered there. */
  showTraySide?: boolean;
}

export function SettingsSheet({
  open,
  onClose,
  traySide,
  onTraySide,
  comfortMode,
  onComfortMode,
  soundEnabled,
  onSoundChange,
  showTraySide = true,
}: SettingsSheetProps): React.ReactElement | null {
  const [howToOpen, setHowToOpen] = useState(false);
  const [localComfort, setLocalComfort] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (comfortMode !== undefined) return;
    void loadComfortMode().then(setLocalComfort);
  }, [comfortMode, open]);

  const isComfort = comfortMode ?? localComfort;
  const toggleComfort = (): void => {
    const next = !isComfort;
    if (onComfortMode) {
      onComfortMode(next);
    } else {
      setLocalComfort(next);
      void saveComfortMode(next);
      document.documentElement.toggleAttribute('data-comfort', next);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="settings-title"
      initialFocusRef={closeRef}
      placement="bottom"
      className="flex max-w-[32rem] flex-col gap-5 bg-[var(--mat-void)] p-5 md:rounded-[var(--radius-lg)]"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="settings-title"
          className="m-0 font-display text-5 font-normal text-[var(--ink-primary)]"
        >
          Settings
        </h2>
        <Button ref={closeRef} onClick={onClose}>
          Done
        </Button>
      </div>

      <SettingsGroup title="Accessibility">
        <SettingsRow
          label="Comfort mode"
          sub="Larger 60pt targets, generous snaps, gentle light, tremor damping"
          trailing={<Toggle label="Comfort mode" on={isComfort} onChange={toggleComfort} />}
        />
      </SettingsGroup>

      {soundEnabled !== undefined && onSoundChange && (
        <SettingsGroup title="Audio">
          <SettingsRow
            label="Sound"
            sub="Soft wood clicks when pieces snap together"
            trailing={
              <Toggle
                label="Sound"
                on={soundEnabled}
                onChange={() => onSoundChange(!soundEnabled)}
              />
            }
          />
        </SettingsGroup>
      )}

      {showTraySide && (
        <SettingsGroup title="Tray">
          <SettingsRow label="Tray side" sub="Where the tray docks on a wide screen">
            <Segmented<TraySide>
              value={traySide}
              onChange={onTraySide}
              options={[
                { value: 'left', ariaLabel: 'Tray side: Left', content: 'Left' },
                { value: 'right', ariaLabel: 'Tray side: Right', content: 'Right' },
              ]}
            />
          </SettingsRow>
        </SettingsGroup>
      )}

      <SettingsGroup title="Help">
        <button
          type="button"
          aria-expanded={howToOpen}
          aria-controls="how-to-play"
          onClick={() => setHowToOpen((v) => !v)}
          className="touch-target flex min-h-[var(--touch-min)] items-center justify-between px-4 text-left text-2 text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]"
        >
          How to play
          <span aria-hidden className="text-[var(--ink-muted)]">
            {howToOpen ? '−' : '+'}
          </span>
        </button>
        {howToOpen && (
          <div
            id="how-to-play"
            className="flex flex-col gap-2 border-t border-[var(--edge-hair)] px-4 py-3 text-2 text-[var(--ink-secondary)]"
          >
            <p className="m-0">
              Pick a photo, choose how many pieces, and start. Pieces wait in the tray; drag one
              onto the mat to work with it.
            </p>
            <p className="m-0">
              On phone, swipe sideways across the tray to browse pieces and pull straight up to
              take one onto the board.
            </p>
            <p className="m-0">
              Drop a piece near where it belongs and it snaps in. Pieces that fit together join,
              wherever they are, so you can build a corner on the mat and bring it over whole.
            </p>
            <p className="m-0">
              The filters above the tray narrow it to edges or a colour without reordering it.
              Stuck? A hint lights the area where a piece goes.
            </p>
            <p className="m-0">There is no way to lose. A piece stays wherever you put it.</p>
          </div>
        )}
      </SettingsGroup>
    </Modal>
  );
}
