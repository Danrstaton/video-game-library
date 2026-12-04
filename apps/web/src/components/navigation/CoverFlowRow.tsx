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

// How long after a touch / wheel / key on the row its scroll still counts as
// the user's (covers momentum + snap). Programmatic scrolls, like restoring
// positions after returning from a detail screen, fall outside it.
const USER_SCROLL_WINDOW_MS = 3000;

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
  // -Infinity, not 0: performance.now() starts at page load, so 0 would
  // count every scroll in the first few seconds as the user's.
  const lastUserInputRef = useRef(-Infinity);
  const reportedIdRef = useRef<string | null>(null);

  const reportFocus = (): void => {
    const cb = onFocusChangeRef.current;
    const container = containerRef.current;
    if (!cb || !container) return;
    if (performance.now() - lastUserInputRef.current > USER_SCROLL_WINDOW_MS) return;
    const focusX = container.scrollLeft + COVER_FLOW_LEFT_PAD;
    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const [id, el] of Object.entries(cardRefs.current)) {
      if (!el) continue;
      const dist = Math.abs(el.offsetLeft - focusX);
      if (dist < bestDist) {
        bestDist = dist;
        bestId = id;
      }
    }
    if (bestId == null || bestId === reportedIdRef.current) return;
    reportedIdRef.current = bestId;
    const item = items.find((it) => String(it[idKey] ?? '') === bestId);
    if (item) cb(item);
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
    const onScroll = (): void => {
      if (rafId != null) return;
      rafId = requestAnimationFrame(() => {
        updateTransforms();
        reportFocus();
        rafId = null;
      });
    };
    const onUserInput = (): void => {
      lastUserInputRef.current = performance.now();
      // Re-report even if this row's front card hasn't changed: touching a
      // row makes it the one the spotlight follows.
      reportedIdRef.current = null;
    };
    const inputEvents = ['touchstart', 'pointerdown', 'wheel', 'keydown'] as const;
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
      setRightPadding();
      requestAnimationFrame(updateTransforms);
    });
    ro.observe(container);
    return () => {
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
