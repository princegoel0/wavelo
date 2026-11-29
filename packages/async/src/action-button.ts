import { createLoaderHandle } from './dom.js';
import type { LoadingController } from './types.js';

export interface LoadingButtonOptions {
  disableWhilePending?: boolean;
  reserveWidth?: boolean;
  loaderType?: string;
}

/**
 * Loading action/button binding (F10).
 * Prevents duplicate submits, preserves native button semantics and focus, and
 * reserves label width so the button does not jump when loading starts.
 */
export function bindLoadingButton(
  button: HTMLButtonElement,
  controller: LoadingController,
  action: (signal: AbortSignal) => Promise<unknown>,
  options: LoadingButtonOptions = {}
): () => void {
  const disableWhilePending = options.disableWhilePending ?? true;
  const slot = button.ownerDocument.createElement('span');
  slot.setAttribute('data-wavelo-button-slot', '');
  button.appendChild(slot);

  const handle = createLoaderHandle(slot, {
    type: options.loaderType ?? 'button-confirm',
    inline: true,
    loading: false,
    decorative: true
  });

  if (options.reserveWidth && typeof button.getBoundingClientRect === 'function') {
    const rect = button.getBoundingClientRect();
    if (rect.width > 0) button.style.minWidth = `${Math.ceil(rect.width)}px`;
  }

  const sync = () => {
    const snap = controller.getSnapshot();
    if (disableWhilePending) button.disabled = snap.pending;
    if (snap.pending) button.setAttribute('aria-busy', 'true');
    else button.removeAttribute('aria-busy');

    handle.update({
      type: options.loaderType ?? 'button-confirm',
      inline: true,
      loading: snap.visible || snap.status === 'success' || snap.status === 'error',
      'data-wavelo-state': snap.pending ? 'loading' : snap.status === 'success' ? 'success' : snap.status === 'error' ? 'error' : 'idle',
      decorative: true
    });
  };

  const onClick = () => {
    if (controller.getSnapshot().pending) return;
    void controller.run(({ signal }) => action(signal)).catch(() => {});
  };

  button.addEventListener('click', onClick);
  const unsub = controller.subscribe(sync);
  sync();

  return () => {
    button.removeEventListener('click', onClick);
    unsub();
    handle.destroy();
    slot.remove();
  };
}
