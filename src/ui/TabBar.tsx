/**
 * v2 spec §3's tab bar. A phone gets a bottom bar, 49pt plus the home
 * indicator's inset; at 768pt and wider it becomes a floating pill
 * bottom-centre (modernize §4 — on top, it sat above Today's hero and pushed
 * the photo down). The same element either way; `Shell` pads its scroller so
 * the last row clears the pill.
 *
 * Selected is an accent icon *and* a primary-ink label, never colour alone
 * (§13). The Today badge is a dot with its own accessible name, never a number.
 */

import { Icon } from './kit';
import { TABS, type Tab } from './tabs';

const LABELS: Record<Tab, string> = { today: 'Today', puzzles: 'Puzzles', collection: 'Collection' };

const ICONS: Record<Tab, () => React.ReactElement> = {
  today: () => <Icon.Home size={22} />,
  puzzles: () => <Icon.Grid size={22} />,
  collection: () => <Icon.Photo size={22} />,
};

export interface TabBarProps {
  active: Tab;
  onSelect: (tab: Tab) => void;
  todayBadge: boolean;
}

export function TabBar({ active, onSelect, todayBadge }: TabBarProps): React.ReactElement {
  return (
    <nav
      aria-label="Tabs"
      className="flex shrink-0 justify-around border-t border-[var(--edge-hair)] bg-[var(--mat-raised)] pb-[env(safe-area-inset-bottom)] shadow-[var(--shadow-card)] md:fixed md:bottom-[max(16px,env(safe-area-inset-bottom))] md:left-1/2 md:z-40 md:-translate-x-1/2 md:justify-center md:gap-1 md:rounded-[var(--radius-pill)] md:border md:border-[var(--edge-hair)] md:p-1 md:shadow-[var(--shadow-raise)]"
    >
      {TABS.map((tab) => {
        const selected = tab === active;
        return (
          <button
            key={tab}
            type="button"
            // The name stays the bare label; the badge is described, not named,
            // so "Today" reads the same with or without the dot.
            aria-label={LABELS[tab]}
            aria-describedby={tab === 'today' && todayBadge ? 'today-badge' : undefined}
            aria-current={selected ? 'page' : undefined}
            onClick={() => onSelect(tab)}
            className={`relative flex min-h-[49px] min-w-[var(--touch-min)] flex-1 flex-col items-center justify-center gap-0.5 text-1 transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)] md:flex-none md:flex-row md:gap-2 md:rounded-[var(--radius-pill)] md:px-4 md:text-2 ${
              selected
                ? 'text-[var(--ink-primary)] md:bg-[var(--accent-dim)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <span className={selected ? 'text-[var(--accent)]' : undefined}>{ICONS[tab]()}</span>
            <span>{LABELS[tab]}</span>
            {tab === 'today' && todayBadge && (
              <span
                id="today-badge"
                role="img"
                aria-label="Daily not played yet"
                className="absolute right-[calc(50%-18px)] top-2 h-2 w-2 rounded-full bg-[var(--accent)] md:right-2"
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}
