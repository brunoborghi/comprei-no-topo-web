import { useEffect } from 'react';

/**
 * Reference-counted central scroll lock manager.
 * Guarantees document.body.style.overflow never leaks "hidden" when multiple
 * overlays, drawers, command bars, or fullscreen charts open/close in any order.
 */
let activeLocks = 0;

export function acquireScrollLock(): () => void {
  if (typeof document === 'undefined') return () => {};
  activeLocks += 1;
  if (activeLocks === 1) {
    document.body.style.overflow = 'hidden';
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeLocks = Math.max(0, activeLocks - 1);
    if (activeLocks === 0) {
      document.body.style.overflow = '';
    }
  };
}

export function resetAllScrollLocks(): void {
  activeLocks = 0;
  if (typeof document !== 'undefined') {
    document.body.style.overflow = '';
  }
}

export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const release = acquireScrollLock();
    return () => {
      release();
    };
  }, [active]);
}

/**
 * Safely scrolls an element into view inside our single <main data-cnt-main-scroll>
 * container without accidentally scrolling overflow-hidden flex ancestors.
 */
export function scrollElementInsideMain(el: HTMLElement | null, offsetPx = 16): void {
  if (!el || typeof document === 'undefined') return;
  const main = document.querySelector<HTMLElement>('[data-cnt-main-scroll="true"]');
  if (main) {
    const mainRect = main.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const targetTop = main.scrollTop + (elRect.top - mainRect.top) - offsetPx;
    main.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
  } else {
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

export function scrollMainToTop(): void {
  if (typeof document === 'undefined') return;
  const main = document.querySelector<HTMLElement>('[data-cnt-main-scroll="true"]');
  if (main) {
    main.scrollTo({ top: 0, behavior: 'auto' });
  }
  if (typeof window !== 'undefined') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
}
