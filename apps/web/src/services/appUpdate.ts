// New-version detection for the installed (Home Screen) app.
//
// The service worker serves the app from its offline cache, so a deploy
// only reaches the phone after the new worker installs in the background.
// It activates straight away (skipWaiting + clients.claim in sw.ts), which
// fires `controllerchange` on this page while it is still running the old
// code. We don't reload there and then (that could drop an edit in
// progress): we flag it, and the UpdateBanner offers a reload.

type Listener = () => void;

let updateReady = false;
const listeners = new Set<Listener>();

export function isUpdateReady(): boolean {
  return updateReady;
}

export function subscribeUpdateReady(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function markUpdateReady(): void {
  if (updateReady) return;
  updateReady = true;
  for (const l of listeners) l();
}

/** The parts of navigator.serviceWorker this uses (injectable for tests). */
export interface SwContainer {
  controller: unknown;
  addEventListener: (type: 'controllerchange', listener: () => void) => void;
}

// A page that had no controller (first visit, first install) also gets a
// controllerchange when the worker claims it, but nothing has changed for
// the user: only flag a change from one worker to another.
export function watchForUpdates(sw: SwContainer): void {
  let hadController = sw.controller != null;
  sw.addEventListener('controllerchange', () => {
    if (hadController) markUpdateReady();
    hadController = true;
  });
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  watchForUpdates(sw);
  window.addEventListener('load', () => {
    // updateViaCache 'none': always fetch sw.js fresh when checking for an
    // update. GitHub Pages sends max-age=600, which otherwise hides a deploy
    // for up to 10 minutes.
    sw.register('sw.js', { updateViaCache: 'none' }).then(
      (reg) => {
        // A Home Screen app is usually resumed, not relaunched: check for a
        // new version each time it comes back to the foreground.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {
              // Offline: try again next time.
            });
          }
        });
      },
      (err: unknown) => {
        console.warn('SW registration failed:', err);
      },
    );
  });
}

/** Test-only: reset module state between cases. */
export function resetUpdateStateForTests(): void {
  updateReady = false;
  listeners.clear();
}
