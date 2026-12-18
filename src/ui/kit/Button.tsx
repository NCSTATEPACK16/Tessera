/**
 * The one button (2026-10-20 modern-look spec §2). Four variants, two sizes,
 * a press that scales to 0.96 — replacing the hand-written class strings that
 * had drifted apart screen by screen. Always clears `--touch-min`. A pill since
 * the modernize spec's C8 (owner ruling 2026-11-21).
 */

import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'primary' | 'default' | 'ghost' | 'outline' | 'danger';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  /** React 19 passes `ref` as a plain prop; `...rest` carries it to the element. */
  ref?: React.Ref<HTMLButtonElement>;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent)] text-[var(--ink-on-accent)] shadow-[var(--shadow-accent)] enabled:hover:brightness-95',
  default:
    'border border-[var(--edge-hair)] bg-[var(--mat-raised)] text-[var(--ink-primary)] shadow-[var(--shadow-card)] enabled:hover:border-[var(--edge-hair-light)]',
  ghost:
    'bg-transparent text-[var(--ink-secondary)] enabled:hover:bg-[var(--mat-deep)] enabled:hover:text-[var(--ink-primary)]',
  // Over a photo (Today's hero): primary ink, no fill — keeps contrast crisp
  // on the scrim while providing subtle hover feedback on alabaster surfaces.
  outline:
    'border border-[var(--edge-hair-light)] bg-transparent text-[var(--ink-primary)] enabled:hover:bg-[var(--mat-deep)]',
  danger:
    'border border-[color-mix(in_srgb,var(--danger)_40%,transparent)] bg-[var(--mat-raised)] text-[var(--danger)] shadow-[var(--shadow-card)] enabled:hover:bg-[color-mix(in_srgb,var(--danger)_8%,transparent)]',
};

const SIZES = { md: 'px-4 text-2', lg: 'px-5 py-3 text-3' } as const;

export function Button({
  variant = 'default',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: ButtonProps): React.ReactElement {
  return (
    <button
      type={type}
      className={`touch-target rounded-[var(--radius-pill)] transition-[transform,background-color,border-color,filter] duration-[var(--duration-fast)] ease-[var(--ease-standard)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] enabled:active:scale-[0.96] disabled:cursor-not-allowed disabled:border disabled:border-[var(--edge-hair)] disabled:bg-[var(--mat-deep)] disabled:text-[var(--ink-muted)] disabled:shadow-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  );
}
