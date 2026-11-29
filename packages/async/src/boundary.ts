import { bindBusyRegion, createLoaderHandle } from './dom.js';

export type BoundaryState = 'content' | 'pending' | 'refresh' | 'empty' | 'error';

export interface LoadingBoundaryOptions {
  retainContent?: boolean;
  renderPending?: () => string;
  renderEmpty?: () => string;
  renderError?: (error: unknown) => string;
}

/**
 * Loading boundary controller (F09 + F18).
 * Distinguishes initial pending from background refresh (preserving content & focus).
 *
 * Security: the HTML returned by the render callbacks and `payload.html` is inserted with
 * `innerHTML` without sanitization. Applications must pass trusted, application-owned markup.
 */
export function createLoadingBoundary(
  container: HTMLElement,
  options: LoadingBoundaryOptions = {}
) {
  const retainContent = options.retainContent ?? true;
  const busy = bindBusyRegion(container);
  let releaseBusy: (() => void) | null = null;
  let contentHtml = container.innerHTML;
  let state: BoundaryState = 'content';

  const overlaySlot = container.ownerDocument.createElement('div');
  overlaySlot.setAttribute('data-wavelo-boundary-slot', '');

  const setBusy = (active: boolean) => {
    if (active && !releaseBusy) releaseBusy = busy.acquire();
    else if (!active && releaseBusy) {
      releaseBusy();
      releaseBusy = null;
    }
  };

  return {
    getState: () => state,
    setState(next: BoundaryState, payload: { html?: string; error?: unknown } = {}) {
      state = next;
      if (next === 'content') {
        setBusy(false);
        if (payload.html !== undefined) {
          contentHtml = payload.html;
          container.innerHTML = contentHtml;
        } else if (!retainContent && contentHtml) {
          container.innerHTML = contentHtml;
        }
        overlaySlot.remove();
        return;
      }
      if (next === 'pending') {
        setBusy(true);
        container.innerHTML = options.renderPending ? options.renderPending() : '';
        return;
      }
      if (next === 'refresh') {
        setBusy(true);
        if (!retainContent) {
          container.innerHTML = options.renderPending ? options.renderPending() : '';
        } else if (!overlaySlot.isConnected) {
          overlaySlot.innerHTML = options.renderPending ? options.renderPending() : '';
          container.appendChild(overlaySlot);
        }
        return;
      }
      if (next === 'empty') {
        setBusy(false);
        container.innerHTML = options.renderEmpty ? options.renderEmpty() : '';
        return;
      }
      if (next === 'error') {
        setBusy(false);
        if (retainContent && contentHtml) {
          overlaySlot.innerHTML = options.renderError ? options.renderError(payload.error) : 'Refresh failed';
          if (!overlaySlot.isConnected) container.appendChild(overlaySlot);
        } else {
          container.innerHTML = options.renderError ? options.renderError(payload.error) : 'Error';
        }
      }
    },
    destroy() {
      setBusy(false);
      overlaySlot.remove();
    }
  };
}

/**
 * Media readiness adapter with source-generation identity (F27).
 * Prevents obsolete load events from revealing stale media after `src` changes.
 * Exactly one listener set is attached to the media element at any time: each
 * `load()` detaches the previous source's unfired listeners before attaching
 * its own, and `destroy()` removes whatever is still pending.
 */
export function createMediaReadiness(
  media: HTMLImageElement | HTMLVideoElement,
  placeholderHost: HTMLElement,
  options: { aspectRatio?: string; loaderType?: string } = {}
) {
  if (options.aspectRatio) {
    placeholderHost.style.aspectRatio = options.aspectRatio;
  }
  const handle = createLoaderHandle(placeholderHost, {
    type: options.loaderType ?? 'image-placeholder',
    label: 'Loading media'
  });
  let generation = 0;
  let status: 'loading' | 'ready' | 'error' = 'loading';
  let attachedListeners: Array<{ type: string; fn: () => void }> = [];

  const detachListeners = () => {
    for (const { type, fn } of attachedListeners) {
      media.removeEventListener(type, fn);
    }
    attachedListeners = [];
  };

  const load = (src: string) => {
    // Drop the superseded source's listeners so rapid source changes cannot
    // accumulate unfired once-listeners on the media element.
    detachListeners();
    const gen = ++generation;
    status = 'loading';
    handle.update({ type: options.loaderType ?? 'image-placeholder', loading: true, label: 'Loading media' });
    media.setAttribute('data-wavelo-media-state', 'loading');

    const settle = (next: 'ready' | 'error') => {
      if (gen !== generation) return;
      detachListeners();
      status = next;
      if (next === 'ready') {
        handle.update({ type: options.loaderType ?? 'image-placeholder', loading: false });
        media.setAttribute('data-wavelo-media-state', 'ready');
      } else {
        handle.update({ type: 'error-shake', loading: true, 'data-wavelo-state': 'error', label: 'Media failed' });
        media.setAttribute('data-wavelo-media-state', 'error');
      }
    };

    const onReady = () => settle('ready');
    const onError = () => settle('error');

    attachedListeners = [
      { type: 'load', fn: onReady },
      { type: 'canplay', fn: onReady },
      { type: 'error', fn: onError }
    ];
    for (const { type, fn } of attachedListeners) {
      media.addEventListener(type, fn, { once: true });
    }
    media.src = src;
  };

  return {
    getStatus: () => status,
    load,
    destroy() {
      generation++;
      detachListeners();
      handle.destroy();
    }
  };
}
