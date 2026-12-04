import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

const COVER_FLOW_LEFT_PAD = 20; // matches px-5 of the section header
const COVER_FLOW_GAP = 8;
// Visual spacing between stacked cards beyond the second neighbour.
const STACK_STEP = 80;

interface CoverFlowRowProps<T> {
  items: T[];
  renderItem: (item: T) => ReactNode;
  idKey?: keyof T & string;
  cardWidth?: number;
  flowKey?: string;
  /** Called with the front (focused) item when the user swipes the row. */
  onFocusChange?: ((item: T) => void) | undefined;
  /** Glide a tapped card to the front (spotlight mode: tap = focus). */
  focusOnTap?: boolean;
}

// Scrolls the app makes itself (restoring a row's position after a detail
// screen, re-padding after a fold / unfold) mustn't move the spotlight. They
// mark the row for a moment; any other scroll is the user's. (This used to
// key off touchstart + a time window, which didn't hold up on iOS Safari.)
const PROGRAMMATIC_SCROLL_MS = 1000;
const IGNORE_UNTIL = 'ignoreScrollUntil';

function ignoreScrollFor(el: HTMLElement, ms: number): void {
  el.dataset[IGNORE_UNTIL] = String(performance.now() + ms);
}

/** Set a shelf's scroll position without it counting as a user swipe. */
export function restoreShelfScroll(el: HTMLElement, left: number): void {
  ignoreScrollFor(el, PROGRAMMATIC_SCROLL_MS);
  el.scrollLeft = left;
}

// Cover-Flow style horizontal scroller. The card whose LEFT edge sits at
// the row's left edge is the "focused" one (flat, full size). Cards to its
// right are tilted inward and stacked back. Snap-scroll lands each card
// flush with the left.
export function CoverFlowRow<T extends object>(props: CoverFlowRowProps<T>) {
  const { items, renderItem, cardWidth = 168, flowKey } = props;
  const idKey = (props.idKey ?? 'id') as keyof T & string;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const onFocusChangeRef = useRef(props.onFocusChange);
  onFocusChangeRef.current = props.onFocusChange;
  const reportedIdRef = useRef<string | null>(null);

  // The front card, from the scroll position alone: every card is the same
  // width, so card i is in front at scrollLeft = i * (cardWidth + gap).
  // (No offsetLeft: what it's measured from differs between browsers here.)
  const reportFocus = (): void => {
    const cb = onFocusChangeRef.current;
    const container = containerRef.current;
    if (!cb || !container || items.length === 0) return;
    if (Number(container.dataset[IGNORE_UNTIL] ?? 0) > performance.now()) return;
    const idx = Math.min(
      items.length - 1,
      Math.max(0, Math.round(container.scrollLeft / (cardWidth + COVER_FLOW_GAP))),
    );
    const item = items[idx];
    if (!item) return;
    const id = String(item[idKey] ?? '');
    if (id === reportedIdRef.current) return;
    reportedIdRef.current = id;
    cb(item);
  };

  const updateTransforms = (): void => {
    const container = containerRef.current;
    if (!container) return;
    const focusX = container.scrollLeft + COVER_FLOW_LEFT_PAD;
    for (const [, el] of Object.entries(cardRefs.current)) {
      if (!el) continue;
      const offset = (el.offsetLeft - focusX) / el.offsetWidth;
      const abs = Math.min(Math.abs(offset), 4);

      // Focused card: NO transform at all + highest z-index + explicit
      // pointer-events so taps definitely go through. Setting transform to ''
      // removes the inline value entirely, pulling the card out of any 3D
      // containing block iOS might otherwise hit-test through.
      if (abs < 0.04) {
        el.style.transform = '';
        el.style.opacity = '1';
        el.style.zIndex = '50';
        el.style.pointerEvents = 'auto';
        el.style.position = 'relative';
        continue;
      }
      el.style.position = '';

      const rotateY = Math.max(-55, Math.min(55, -offset * 30));
      const scale = Math.max(0.76, 1 - abs * 0.1);
      const translateZ = -Math.min(140, abs * 45);
      // Pull cards toward the focused one so the row reads as a stack.
      // Up to 2 cards out the pull matches the original phone-width look;
      // past that, every further card closes to a fixed STACK_STEP so wide
      // screens (unfolded iPhone Duo, landscape) show an evenly fanned
      // shelf instead of the stack breaking apart into gaps.
      const rawAbs = Math.abs(offset);
      const step = el.offsetWidth + COVER_FLOW_GAP;
      const pullAmount =
        rawAbs <= 2
          ? Math.max(0, rawAbs - 1) * 42
          : 42 + (rawAbs - 2) * Math.max(0, step - STACK_STEP);
      const translateX = offset > 0 ? -pullAmount : pullAmount;
      const opacity = Math.max(0.4, 1 - abs * 0.22);
      el.style.transform = `translate3d(${String(translateX)}px, 0, ${String(translateZ)}px) rotateY(${String(rotateY)}deg) scale(${String(scale)})`;
      el.style.opacity = String(opacity);
      // Nearer cards overlap farther ones.
      el.style.zIndex = abs < 1.2 ? '20' : String(Math.max(1, 19 - Math.floor(rawAbs)));
    }
  };

  const setRightPadding = (): void => {
    const c = containerRef.current;
    const inner = innerRef.current;
    if (!c || !inner) return;
    const n = items.length;
    const naturalContent = n * cardWidth + Math.max(0, n - 1) * COVER_FLOW_GAP;
    // Trailing room = clientWidth - cardWidth so the last card can scroll
    // its left edge to focus.
    const tail = Math.max(40, c.clientWidth - cardWidth + 40);
    inner.style.width = `${String(naturalContent + tail)}px`;
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    let rafId: number | null = null;
    let settleTimer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = (): void => {
      // Also report once scrolling settles, in case frames were skipped
      // during momentum scrolling.
      if (settleTimer != null) clearTimeout(settleTimer);
      settleTimer = setTimeout(reportFocus, 120);
      if (rafId != null) return;
      rafId = requestAnimationFrame(() => {
        updateTransforms();
        reportFocus();
        rafId = null;
      });
    };
    const onUserInput = (): void => {
      // Touching a row makes it the one the spotlight follows, even if its
      // front card hasn't changed.
      reportedIdRef.current = null;
      delete container.dataset[IGNORE_UNTIL];
    };
    const inputEvents = ['touchstart', 'pointerdown', 'wheel'] as const;
    for (const ev of inputEvents) {
      container.addEventListener(ev, onUserInput, { passive: true });
    }
    container.addEventListener('scroll', onScroll, { passive: true });
    setRightPadding();
    requestAnimationFrame(() => {
      setRightPadding();
      updateTransforms();
    });
    const ro = new ResizeObserver(() => {
      // A narrower row can clamp scrollLeft: not a swipe.
      ignoreScrollFor(container, 300);
      setRightPadding();
      requestAnimationFrame(updateTransforms);
    });
    ro.observe(container);
    return () => {
      if (rafId != null) cancelAnimationFrame(rafId);
      if (settleTimer != null) clearTimeout(settleTimer);
      container.removeEventListener('scroll', onScroll);
      for (const ev of inputEvents) container.removeEventListener(ev, onUserInput);
      ro.disconnect();
    };
  }, [items]);

  return (
    <div
      ref={containerRef}
      data-flowkey={flowKey}
      className="overflow-x-auto no-scrollbar"
      style={{
        scrollSnapType: 'x mandatory',
        scrollBehavior: 'smooth',
        scrollPaddingInlineStart: `${String(COVER_FLOW_LEFT_PAD)}px`,
        paddingLeft: `${String(COVER_FLOW_LEFT_PAD)}px`,
        paddingTop: '6px',
        paddingBottom: '14px',
        perspective: '1200px',
      }}
    >
      <div
        ref={innerRef}
        className="flex items-center"
        style={{ gap: `${String(COVER_FLOW_GAP)}px` }}
      >
        {items.map((item) => {
          const id = String(item[idKey] ?? '');
          return (
            <div
              key={id}
              ref={(el) => {
                cardRefs.current[id] = el;
              }}
              className="shrink-0"
              onClickCapture={
                props.focusOnTap
                  ? (e) => {
                      const c = containerRef.current;
                      if (!c) return;
                      c.scrollTo({
                        left: e.currentTarget.offsetLeft - c.offsetLeft - COVER_FLOW_LEFT_PAD,
                        behavior: 'smooth',
                      });
                    }
                  : undefined
              }
              style={{
                width: `${String(cardWidth)}px`,
                scrollSnapAlign: 'start',
                transition: 'transform 140ms ease-out, opacity 140ms ease-out',
                transformOrigin: 'left center',
                touchAction: 'manipulation',
              }}
            >
              {renderItem(item)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
