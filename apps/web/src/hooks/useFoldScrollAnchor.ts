import { useEffect } from 'react';

// Keeps the reader's place when the viewport width changes underneath them:
// folding / unfolding an iPhone Duo (5.4" outer ↔ 7.6" inner display) or
// rotating. Grids and shelves reflow at the new width, so the same
// window.scrollY lands on different content; Safari doesn't do CSS scroll
// anchoring for us. We remember which element sits near the top of the
// screen while scrolling, then after a width change scroll so that element
// is back at the same offset.
//
// Horizontal shelf positions survive on their own: CoverFlowRow cards are a
// fixed width, so a row's scrollLeft still maps to the same focused card.

const PROBE_Y = 96; // px below the top safe area: past the status bar, onto content

interface Anchor {
  el: Element;
  top: number;
}

function findAnchor(): Anchor | null {
  // Skip while the page is scrolled to the very top: restoring "top" is free.
  if (window.scrollY <= 0) return null;
  // Probe a few points across the row: the centre can fall in a gutter
  // between columns, which would anchor to a whole multi-column container
  // instead of a single row and restore imprecisely.
  for (const fx of [0.25, 0.5, 0.75]) {
    const el = document.elementFromPoint(window.innerWidth * fx, PROBE_Y);
    if (!el || el === document.documentElement || el === document.body) continue;
    // Ignore fixed overlays (sheets, podcast player): they don't move with the page.
    if (el.closest('.fixed')) return null;
    const rect = el.getBoundingClientRect();
    if (rect.height < window.innerHeight / 2) return { el, top: rect.top };
  }
  return null;
}

export function useFoldScrollAnchor(): void {
  useEffect(() => {
    let anchor: Anchor | null = null;
    let width = window.innerWidth;
    let rafId: number | null = null;

    const record = (): void => {
      rafId ??= requestAnimationFrame(() => {
        rafId = null;
        anchor = findAnchor();
      });
    };

    const onResize = (): void => {
      if (window.innerWidth === width) return; // height-only: keyboard, toolbar
      width = window.innerWidth;
      const saved = anchor;
      if (!saved) return;
      // Two frames: one for React/Tailwind reflow, one for CoverFlowRow's
      // ResizeObserver to re-pad its rows.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!saved.el.isConnected) return;
          const delta = saved.el.getBoundingClientRect().top - saved.top;
          if (Math.abs(delta) > 1) window.scrollBy(0, delta);
          anchor = findAnchor();
        });
      });
    };

    window.addEventListener('scroll', record, { passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      if (rafId != null) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', record);
      window.removeEventListener('resize', onResize);
    };
  }, []);
}
