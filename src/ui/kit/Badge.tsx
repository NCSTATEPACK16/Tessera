/**
 * A small mono pill (2026-10-20 modern-look spec §2). The tone is decoration;
 * the word is the signal — a Badge never carries meaning by colour alone (§13).
 */

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warn' | 'danger' | 'muted';

interface ToneStyle {
  color: string;
  background: string;
  borderColor: string;
}

const NEUTRAL_STYLE: ToneStyle = {
  color: 'var(--ink-secondary)',
  background: 'var(--mat-deep)',
  borderColor: 'var(--edge-hair)',
};

const tinted = (token: string): ToneStyle => ({
  color: token,
  background: `color-mix(in srgb, ${token} 6%, var(--mat-raised))`,
  borderColor: `color-mix(in srgb, ${token} 28%, var(--edge-hair))`,
});

const TONES: Record<BadgeTone, ToneStyle> = {
  neutral: NEUTRAL_STYLE,
  muted: NEUTRAL_STYLE,
  accent: tinted('var(--accent)'),
  success: tinted('var(--success)'),
  warn: tinted('var(--warn)'),
  danger: tinted('var(--danger)'),
};

export function Badge({
  label,
  tone = 'muted',
  icon,
}: {
  label: string;
  tone?: BadgeTone;
  /** A glyph before the word — shape alongside colour, never instead of the word. */
  icon?: React.ReactNode;
}): React.ReactElement {
  const style = TONES[tone];
  return (
    <span
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-[var(--radius-pill)] border px-[8px] py-[2px] font-data text-1 uppercase tracking-[var(--tracking-eyebrow)]"
      style={style}
    >
      {icon}
      {label}
    </span>
  );
}
