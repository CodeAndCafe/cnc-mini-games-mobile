/**
 * Shared Web Audio manager & visibility lifecycle helper for all 4 mini-game overlays.
 * Consolidates 4 separate AudioContext singletons into ONE lifecycle-managed context
 * that suspends when hidden and suspends/closes cleanly when the last overlay unmounts.
 */

let sharedAudioCtx: AudioContext | null = null;
let activeOverlayConsumers = 0;
let visibilityListenerAttached = false;

function handleVisibilityChange(): void {
  if (!sharedAudioCtx) return;
  try {
    if (typeof document !== 'undefined' && document.hidden) {
      if (sharedAudioCtx.state === 'running') {
        void sharedAudioCtx.suspend().catch(() => {});
      }
    } else if (activeOverlayConsumers > 0 && sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
  } catch {
    // Non-fatal audio lifecycle error
  }
}

function ensureVisibilityListener(): void {
  if (visibilityListenerAttached || typeof document === 'undefined') return;
  visibilityListenerAttached = true;
  document.addEventListener('visibilitychange', handleVisibilityChange);
}

export function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && Boolean(document.hidden);
}

export function subscribeDocumentVisibility(onChange: (hidden: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const listener = () => onChange(Boolean(document.hidden));
  document.addEventListener('visibilitychange', listener);
  return () => {
    document.removeEventListener('visibilitychange', listener);
  };
}

export function acquireArcadeAudio(): () => void {
  activeOverlayConsumers += 1;
  ensureVisibilityListener();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeOverlayConsumers = Math.max(0, activeOverlayConsumers - 1);
    if (activeOverlayConsumers === 0) {
      suspendOrCloseArcadeAudio(true);
    }
  };
}

export function getSharedArcadeAudioContext(): AudioContext | null {
  if (isDocumentHidden()) return null;
  try {
    const Ctor =
      typeof window !== 'undefined'
        ? (window.AudioContext ??
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)
        : undefined;
    if (!Ctor) return null;
    ensureVisibilityListener();
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function suspendOrCloseArcadeAudio(close = false): void {
  const ctx = sharedAudioCtx;
  if (!ctx) return;
  try {
    if (close) {
      sharedAudioCtx = null;
      if (ctx.state !== 'closed' && typeof ctx.close === 'function') {
        void ctx.close().catch(() => {});
      }
    } else if (ctx.state === 'running' && typeof ctx.suspend === 'function') {
      void ctx.suspend().catch(() => {});
    }
  } catch {
    // Non-fatal audio teardown error
  }
}

export function resetArcadeAudioForTests(): void {
  activeOverlayConsumers = 0;
  suspendOrCloseArcadeAudio(true);
}
