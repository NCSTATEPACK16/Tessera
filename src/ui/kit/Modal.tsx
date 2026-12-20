/**
 * Accessible archival modal / bottom-sheet dialog (Alabaster Lightbox rebuild,
 * Review #8 & #9). Handles focus save/restore, initial focus placement, Tab
 * cycling inside the dialog, Escape-to-close without leaking to outer dialogs,
 * and safe-area bottom padding.
 */

import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface ModalProps {
  open?: boolean;
  onClose?: () => void;
  labelledBy?: string;
  /** Fallback accessible name when `labelledBy` is not provided. */
  label?: string;
  children: ReactNode;
  /** Applied to the inner dialog panel. */
  className?: string;
  backdropClassName?: string;
  testId?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  placement?: 'center' | 'bottom';
  closeOnBackdrop?: boolean;
}

export function Modal({
  open = true,
  onClose,
  labelledBy,
  label,
  children,
  className = '',
  backdropClassName = '',
  testId,
  initialFocusRef,
  placement = 'center',
  closeOnBackdrop = true,
}: ModalProps): React.ReactElement | null {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const panel = panelRef.current;
    if (panel) {
      const target =
        initialFocusRef?.current ??
        panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR) ??
        panel;
      target.focus();
    }

    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, [open, initialFocusRef]);

  if (!open) return null;

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (closeOnBackdrop && onCloseRef.current && event.target === event.currentTarget) {
      onCloseRef.current();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      if (onCloseRef.current) {
        event.stopPropagation();
        event.preventDefault();
        onCloseRef.current();
      }
      return;
    }

    if (event.key !== 'Tab') return;

    const panel = panelRef.current;
    if (!panel) return;

    const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    if (focusables.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || active === panel || !panel.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !panel.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  };

  const backdropLayout =
    placement === 'bottom' ? 'items-end justify-center' : 'items-center justify-center p-4';
  const panelShape =
    placement === 'bottom' ? 'rounded-t-[var(--radius-lg)]' : 'rounded-[var(--radius-lg)]';

  return (
    <div
      className={`fixed inset-0 z-50 flex ${backdropLayout} bg-[rgb(31_27_24_/_0.42)] backdrop-blur-sm ${backdropClassName}`}
      onClick={handleBackdropClick}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        data-testid={testId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`relative max-h-[calc(100dvh-2rem)] w-full overflow-y-auto border border-[var(--edge-hair)] bg-[var(--mat-raised)] text-[var(--ink-primary)] shadow-[var(--shadow-raise)] outline-none ${panelShape} ${className}`}
        style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom))' }}
      >
        {children}
      </div>
    </div>
  );
}
