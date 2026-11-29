import type { LoadingController, LoadingSnapshot } from './types.js';

const STATE_MAP: Record<LoadingSnapshot['status'], string> = {
  idle: 'idle',
  pending: 'loading',
  success: 'success',
  error: 'error',
  cancelled: 'idle'
};

export function bindControllerToElement(
  controller: LoadingController,
  element: HTMLElement
): () => void {
  const sync = (snapshot: LoadingSnapshot) => {
    element.setAttribute('loading', String(snapshot.visible));
    element.setAttribute('data-wavelo-state', STATE_MAP[snapshot.status]);
    if (!snapshot.progress.indeterminate && snapshot.progress.value !== undefined) {
      element.setAttribute('value', String(snapshot.progress.value));
      element.setAttribute('max', String(snapshot.progress.max));
    } else {
      element.removeAttribute('value');
    }
  };

  sync(controller.getSnapshot());
  return controller.subscribe(sync);
}
