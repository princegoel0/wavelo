import { ensureStyles, renderLoader } from '@wavelo/core';
import type { LoaderConfig, StyleOptions } from '@wavelo/core';
import { createAnnouncementPolicy } from './announcer.js';
import type { AnnouncementPolicyOptions } from './announcer.js';
import type { LoadingController } from './types.js';

export interface LoaderHandle {
  update: (nextConfig: LoaderConfig) => void;
  getElement: () => HTMLElement | null;
  destroy: () => void;
}

function structuralSignature(config: LoaderConfig): string {
  return JSON.stringify([
    config.type ?? null,
    config.count ?? null,
    Boolean(config.inline),
    Boolean(config.decorative),
    config.loading !== false,
    config.label ?? null,
    config.labelledBy ?? null,
    config.describedBy ?? null,
    config.brand ?? null
  ]);
}

function patchInPlace(node: HTMLElement, config: LoaderConfig, supportsProgress: boolean): void {
  if (config.size !== undefined) node.style.setProperty('--wavelo-size', String(config.size));
  else node.style.removeProperty('--wavelo-size');

  if (config.width !== undefined) node.style.setProperty('--wavelo-width', String(config.width));
  else node.style.removeProperty('--wavelo-width');

  if (config.height !== undefined) node.style.setProperty('--wavelo-height', String(config.height));
  else node.style.removeProperty('--wavelo-height');

  if (config.color !== undefined) node.style.setProperty('--wavelo-color', config.color);
  else node.style.removeProperty('--wavelo-color');

  if (config.secondaryColor !== undefined) node.style.setProperty('--wavelo-secondary-color', config.secondaryColor);
  else node.style.removeProperty('--wavelo-secondary-color');

  if (config.backgroundColor !== undefined) node.style.setProperty('--wavelo-background', config.backgroundColor);
  else node.style.removeProperty('--wavelo-background');

  if (config.duration !== undefined) node.style.setProperty('--wavelo-duration', String(config.duration));
  else node.style.removeProperty('--wavelo-duration');

  if (config.strokeWidth !== undefined) node.style.setProperty('--wavelo-stroke', `${config.strokeWidth}px`);
  else node.style.removeProperty('--wavelo-stroke');

  if (config.direction !== undefined) node.style.setProperty('--wavelo-direction', config.direction);
  else node.style.removeProperty('--wavelo-direction');

  if (config.paused !== undefined) node.style.setProperty('--wavelo-play-state', config.paused ? 'paused' : 'running');
  else node.style.removeProperty('--wavelo-play-state');

  const max = config.max ?? 100;
  if (config.value !== undefined) {
    const pct = (config.value / max) * 100;
    node.style.setProperty('--wavelo-progress', `${pct}%`);
    if (supportsProgress) {
      node.style.setProperty('--wavelo-count', String(Math.round(pct)));
      if (node.getAttribute('role') === 'progressbar') {
        node.setAttribute('aria-valuenow', String(config.value));
        node.setAttribute('aria-valuemax', String(max));
      }
    }
  } else {
    node.style.removeProperty('--wavelo-progress');
    node.style.removeProperty('--wavelo-count');
  }

  if (config.valueText !== undefined) {
    node.setAttribute('data-wavelo-value-text', config.valueText);
    if (node.getAttribute('role') === 'progressbar') {
      node.setAttribute('aria-valuetext', config.valueText);
    }
  } else if (config.type === 'progress-label-inline') {
    const pct = config.value !== undefined ? Math.round((config.value / max) * 100) : 35;
    node.setAttribute('data-wavelo-value-text', `${pct}%`);
  } else {
    node.removeAttribute('data-wavelo-value-text');
    node.removeAttribute('aria-valuetext');
  }

  const stateAttr = config['data-wavelo-state'];
  if (stateAttr !== undefined) node.setAttribute('data-wavelo-state', String(stateAttr));
  else node.removeAttribute('data-wavelo-state');
}

/**
 * Updatable DOM loader handle (F04).
 * Patches compatible visual/ARIA attributes in place so CSS transitions interpolate
 * smoothly without replacing DOM nodes; re-renders only for structural changes.
 */
export function createLoaderHandle(
  container: HTMLElement,
  initialConfig: LoaderConfig = {},
  styleOptions: StyleOptions = {}
): LoaderHandle {
  let destroyed = false;
  let currentConfig = { ...initialConfig };
  let lastResult = renderLoader(currentConfig);
  let lastSig = structuralSignature(currentConfig);

  const renderFull = () => {
    if (destroyed) return;
    lastResult = renderLoader(currentConfig);
    if (lastResult.css) ensureStyles(lastResult.css, styleOptions);
    container.innerHTML = lastResult.html;
  };

  renderFull();

  return {
    update(nextConfig: LoaderConfig) {
      if (destroyed) return;
      currentConfig = { ...nextConfig };
      const nextSig = structuralSignature(currentConfig);
      const existingNode = container.querySelector('.wavelo') as HTMLElement | null;
      const canPatchInPlace =
        nextSig === lastSig &&
        existingNode !== null &&
        currentConfig.loading !== false &&
        lastResult.definition.id !== 'progress-steps' &&
        lastResult.definition.id !== 'progress-dots-fill' &&
        lastResult.definition.id !== 'progress-multi-step' &&
        lastResult.definition.id !== 'progress-orbit-fill' &&
        lastResult.definition.id !== 'progress-upload-multi' &&
        lastResult.definition.id !== 'progress-signal' &&
        lastResult.definition.id !== 'progress-path';

      if (canPatchInPlace) {
        patchInPlace(existingNode, currentConfig, Boolean(lastResult.definition.supportsProgress));
        return;
      }

      lastSig = nextSig;
      renderFull();
    },
    getElement: () => (destroyed ? null : (container.querySelector('.wavelo') as HTMLElement | null)),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (typeof container.replaceChildren === 'function') container.replaceChildren();
      else container.textContent = '';
    }
  };
}

interface BusyOwnerState {
  count: number;
  previousBusy: string | null;
}

const busyOwners = new WeakMap<HTMLElement, BusyOwnerState>();

export interface BusyRegionBinding {
  acquire: () => () => void;
  bindController: (controller: LoadingController) => () => void;
  isBusy: () => boolean;
}

/**
 * Accessible busy-region ownership (F05).
 * Reference-counts `aria-busy` across nested owners and restores any pre-existing
 * `aria-busy` attribute on final release. Never traps focus or locks scroll.
 */
export function bindBusyRegion(region: HTMLElement): BusyRegionBinding {
  const acquire = () => {
    let released = false;
    let state = busyOwners.get(region);
    if (!state) {
      state = { count: 0, previousBusy: region.getAttribute('aria-busy') };
      busyOwners.set(region, state);
    }
    state.count += 1;
    region.setAttribute('aria-busy', 'true');

    return () => {
      if (released) return;
      released = true;
      const current = busyOwners.get(region);
      if (!current) return;
      current.count = Math.max(0, current.count - 1);
      if (current.count === 0) {
        if (current.previousBusy === null) region.removeAttribute('aria-busy');
        else region.setAttribute('aria-busy', current.previousBusy);
        busyOwners.delete(region);
      }
    };
  };

  return {
    acquire,
    bindController(controller: LoadingController) {
      let release: (() => void) | null = null;
      const sync = (pending: boolean) => {
        if (pending && !release) {
          release = acquire();
        } else if (!pending && release) {
          release();
          release = null;
        }
      };
      sync(controller.getSnapshot().pending);
      const unsubscribe = controller.subscribe((snap) => sync(snap.pending));
      return () => {
        unsubscribe();
        if (release) {
          release();
          release = null;
        }
      };
    },
    isBusy: () => (busyOwners.get(region)?.count ?? 0) > 0
  };
}

export interface StatusRegionHandle {
  announce: (message: string) => void;
  bindController: (controller: LoadingController) => () => void;
  destroy: () => void;
}

/**
 * Scoped live-region announcer (F06).
 * Mounts a single visually-hidden `role="status"` node and drives it with `createAnnouncementPolicy`.
 */
export function mountStatusRegion(
  container: HTMLElement,
  options: AnnouncementPolicyOptions = {}
): StatusRegionHandle {
  const policy = createAnnouncementPolicy(options);
  const el = container.ownerDocument.createElement('span');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  el.style.cssText =
    'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
  container.appendChild(el);

  let destroyed = false;

  const announce = (message: string) => {
    if (!destroyed) el.textContent = message;
  };

  return {
    announce,
    bindController(controller: LoadingController) {
      const unsubscribe = controller.subscribe((snapshot) => {
        const event = policy.evaluate(snapshot);
        if (event) announce(event.message);
      });
      return unsubscribe;
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      policy.reset();
      el.remove();
    }
  };
}
