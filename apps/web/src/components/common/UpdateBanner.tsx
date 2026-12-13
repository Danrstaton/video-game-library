import { useState, useSyncExternalStore } from 'react';
import { isUpdateReady, subscribeUpdateReady } from '../../services/appUpdate.js';
import { Icon } from './Icon.js';

// "A new version is ready" pill, shown once the service worker has
// installed a deploy. Tapping it reloads into the new version; it never
// reloads by itself, so an edit in progress is never lost.
export function UpdateBanner({ aboveMiniPlayer = false }: { aboveMiniPlayer?: boolean }) {
  const ready = useSyncExternalStore(subscribeUpdateReady, isUpdateReady, () => false);
  const [dismissed, setDismissed] = useState(false);
  if (!ready || dismissed) return null;

  return (
    // Bottom of the screen, clear of the header tabs; lifted over the
    // podcast mini player when it's showing.
    <div className="fixed bottom-0 inset-x-0 z-[60] pb-safe px-safe pointer-events-none flex justify-center">
      <div
        role="status"
        className={`${aboveMiniPlayer ? 'mb-[84px]' : 'mb-4'} mx-3 glass rounded-full pl-4 pr-1.5 py-1.5 flex items-center gap-2 pointer-events-auto shadow-lg shadow-black/40`}
      >
        <span className="text-[13px] text-zinc-200">Update available</span>
        <button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
          className="rounded-full px-3 py-1 text-[13px] font-semibold text-ink-950"
          style={{ background: '#d4a574' }}
        >
          Reload
        </button>
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
          }}
          className="rounded-full p-1.5 text-zinc-400"
          aria-label="Dismiss update"
        >
          <Icon name="close" className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
