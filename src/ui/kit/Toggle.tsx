/**
 * An on/off control drawn as a switch (2026-10-20 modern-look spec §2).
 *
 * Still a toggle *button* with `aria-pressed`, not `role="switch"`: screen
 * readers announce both, and the browser suite asserts `aria-pressed` on every
 * assist. The thumb's position is the non-colour signal (§13); the hit area is
 * the whole `touch-target`, so the 26px track never shrinks what a finger can
 * land on — 44pt, or 60 under comfort.
 */

export interface ToggleProps {
  on: boolean;
  onChange: () => void;
  /** The accessible name — the row's visible label says the same thing. */
  label: string;
  disabled?: boolean;
}

export function Toggle({ on, onChange, label, disabled = false }: ToggleProps): React.ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onChange}
      className="touch-target flex items-center justify-end rounded-[var(--radius-pill)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed"
    >
      <span
        aria-hidden
        className={`flex h-[26px] w-[44px] items-center rounded-full border p-[2px] transition-colors duration-[var(--duration-base)] ${
          disabled
            ? 'border-[var(--edge-hair)] bg-[var(--mat-deep)]'
            : on
              ? 'border-[var(--accent)] bg-[var(--accent)]'
              : 'border-[var(--handle-bar)] bg-[var(--mat-deep)]'
        }`}
      >
        <span
          className={`h-[20px] w-[20px] rounded-full border bg-[var(--mat-raised)] shadow-[var(--shadow-card)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-standard)] ${
            on ? 'translate-x-[18px] border-transparent' : 'translate-x-0 border-[var(--handle-bar)]'
          }`}
        />
      </span>
    </button>
  );
}
