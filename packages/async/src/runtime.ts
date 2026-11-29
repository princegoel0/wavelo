import { styleKey } from '@wavelo/core';
import type { LoadingController } from './types.js';

/**
 * Visibility-aware animation coordinator (F19).
 * Pauses offscreen or background-tab loaders via `--wavelo-play-state` without
 * overriding explicit `paused` or stopping application async work.
 */
export function createVisibilityCoordinator() {
  const observed = new Set<HTMLElement>();
  const hiddenElements = new WeakSet<HTMLElement>();
  let docHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';

  const applyPlayState = (el: HTMLElement) => {
    const explicitPaused = el.getAttribute('data-wavelo-explicit-paused') === 'true';
    if (explicitPaused) return;
    if (docHidden || hiddenElements.has(el)) {
      el.style.setProperty('--wavelo-play-state', 'paused');
    } else {
      el.style.removeProperty('--wavelo-play-state');
    }
  };

  const io =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => {
          for (const entry of entries) {
            const el = entry.target as HTMLElement;
            if (entry.isIntersecting) hiddenElements.delete(el);
            else hiddenElements.add(el);
            applyPlayState(el);
          }
        })
      : null;

  const onVisibilityChange = () => {
    docHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    for (const el of observed) applyPlayState(el);
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return {
    observe(el: HTMLElement) {
      observed.add(el);
      io?.observe(el);
      applyPlayState(el);
      return () => {
        observed.delete(el);
        io?.unobserve(el);
      };
    },
    dispose() {
      io?.disconnect();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      observed.clear();
    }
  };
}

/**
 * Document / ShadowRoot-aware stylesheet target manager (F21).
 * Reference-counts and deduplicates injected slices inside iframes or Shadow DOM roots.
 */
export function createTargetStyleManager(
  target: Document | ShadowRoot,
  options: { nonce?: string } = {}
) {
  const counts = new Map<string, number>();
  const elements = new Map<string, HTMLStyleElement>();
  const ownerDoc = 'head' in target ? target : target.ownerDocument;
  const hostContainer = 'head' in target ? target.head : target;

  return {
    ensure(css: string): () => void {
      if (!css || !ownerDoc || !hostContainer) return () => {};
      const key = styleKey(css);
      const current = counts.get(key) ?? 0;
      counts.set(key, current + 1);
      if (current === 0) {
        const el = ownerDoc.createElement('style');
        el.setAttribute('data-wavelo-style', key);
        if (options.nonce) el.setAttribute('nonce', options.nonce);
        el.textContent = css;
        hostContainer.appendChild(el);
        elements.set(key, el);
      }
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const next = (counts.get(key) ?? 1) - 1;
        if (next <= 0) {
          counts.delete(key);
          elements.get(key)?.remove();
          elements.delete(key);
        } else {
          counts.set(key, next);
        }
      };
    },
    activeKeys: () => [...counts.keys()]
  };
}

/**
 * Local opt-in loading diagnostics inspector (F24).
 * Records active controllers and mounted style targets without telemetry or sensitive payloads.
 */
export function createLoadingDiagnostics() {
  const controllers = new Map<string, LoadingController>();
  const styleTargets = new Set<string>();

  return {
    registerController(name: string, controller: LoadingController) {
      controllers.set(name, controller);
      return () => controllers.delete(name);
    },
    registerStyleTarget(id: string) {
      styleTargets.add(id);
      return () => styleTargets.delete(id);
    },
    inspect() {
      const operations = [...controllers.entries()].map(([name, ctrl]) => {
        const snap = ctrl.getSnapshot();
        return {
          name,
          operationId: snap.operationId,
          status: snap.status,
          pending: snap.pending,
          visible: snap.visible,
          isSlow: snap.isSlow,
          indeterminate: snap.progress.indeterminate
        };
      });
      return {
        operations,
        styleTargets: [...styleTargets]
      };
    }
  };
}
