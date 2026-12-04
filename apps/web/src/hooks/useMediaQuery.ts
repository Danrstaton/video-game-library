import { useSyncExternalStore } from 'react';

// Mirrors the `wide` screen in tailwind.config.ts: the unfolded iPhone Duo
// inner display (and iPads). Keep the two strings in sync.
export const WIDE_QUERY = '(min-width: 600px) and (pointer: coarse)';

// Live boolean for a CSS media query; re-renders when it flips (fold /
// unfold, rotation).
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => {
        mql.removeEventListener('change', onChange);
      };
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
