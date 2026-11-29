export type RegionStatus = 'loading' | 'ready' | 'error';

export interface PartialRevealRegion {
  key: string;
  skeletonHtml: string;
}

/**
 * Partial-data skeleton reveal (F33).
 * Updates individual keyed regions in place without remounting the parent container,
 * preserving existing input/focus state in ready sibling regions.
 *
 * Security: `skeletonHtml`, `readyHtml` and `errorHtml` are written to `innerHTML`
 * without sanitization. Applications must pass only trusted, application-owned markup.
 */
export function createPartialReveal(
  container: HTMLElement,
  regions: readonly PartialRevealRegion[],
  options: { reducedMotion?: boolean } = {}
) {
  const states = new Map<string, RegionStatus>();
  const skeletons = new Map<string, string>();
  for (const r of regions) {
    if (states.has(r.key)) throw new Error(`Duplicate partial-reveal region: ${r.key}`);
    states.set(r.key, 'loading');
    skeletons.set(r.key, r.skeletonHtml);
  }
  if (options.reducedMotion) {
    container.setAttribute('data-wavelo-motion', 'always');
  }

  const findRegion = (key: string) => {
    if (!states.has(key)) throw new Error(`Unknown partial-reveal region: ${key}`);
    return Array.from(container.querySelectorAll('[data-wavelo-region]')).find(
      (element) => element.getAttribute('data-wavelo-region') === key
    ) as HTMLElement | undefined ?? null;
  };

  return {
    getState: (key: string) => states.get(key),
    reveal(key: string, readyHtml: string) {
      const el = findRegion(key);
      if (!el) return;
      states.set(key, 'ready');
      el.setAttribute('data-wavelo-region-state', 'ready');
      el.removeAttribute('aria-busy');
      el.innerHTML = readyHtml;
    },
    fail(key: string, errorHtml: string) {
      const el = findRegion(key);
      if (!el) return;
      states.set(key, 'error');
      el.setAttribute('data-wavelo-region-state', 'error');
      el.removeAttribute('aria-busy');
      el.innerHTML = errorHtml;
    },
    resetRegion(key: string) {
      const el = findRegion(key);
      const sk = skeletons.get(key);
      if (!el || sk === undefined) return;
      states.set(key, 'loading');
      el.setAttribute('data-wavelo-region-state', 'loading');
      el.setAttribute('aria-busy', 'true');
      el.innerHTML = sk;
    }
  };
}

export type AttentionPriority = 'foreground' | 'normal' | 'background';

export interface AttentionItem {
  id: string;
  priority?: AttentionPriority;
  focusOwned?: boolean;
  hasActionableError?: boolean;
}

export interface AttentionSnapshot {
  visibleIds: readonly string[];
  hiddenIds: readonly string[];
  hiddenCount: number;
  summaryLabel: string | undefined;
}

const PRIORITY_RANK: Record<AttentionPriority, number> = {
  foreground: 3,
  normal: 2,
  background: 1
};

/**
 * Loading attention coordinator (F34).
 * Arbitrates presentation visibility across simultaneous operations without hiding
 * failures, focus-owned items, or underlying task state.
 */
export function createAttentionCoordinator(options: { maxVisible?: number } = {}) {
  const maxVisible = Math.max(1, options.maxVisible ?? 2);
  const items = new Map<string, Required<AttentionItem> & { seq: number }>();
  let seqCounter = 0;

  const evaluate = (): AttentionSnapshot => {
    const all = [...items.values()];
    const pinned = all.filter((i) => i.focusOwned || i.hasActionableError);
    const rest = all
      .filter((i) => !i.focusOwned && !i.hasActionableError)
      .sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || a.seq - b.seq);

    const remainingSlots = Math.max(0, maxVisible - pinned.length);
    const visibleIds = [...pinned.map((i) => i.id), ...rest.slice(0, remainingSlots).map((i) => i.id)];
    const visibleSet = new Set(visibleIds);
    const hiddenIds = all.filter((i) => !visibleSet.has(i.id)).map((i) => i.id);

    return {
      visibleIds,
      hiddenIds,
      hiddenCount: hiddenIds.length,
      summaryLabel: hiddenIds.length > 0 ? `${hiddenIds.length} background loading operation(s) active` : undefined
    };
  };

  return {
    register(item: AttentionItem) {
      items.set(item.id, {
        id: item.id,
        priority: item.priority ?? 'normal',
        focusOwned: Boolean(item.focusOwned),
        hasActionableError: Boolean(item.hasActionableError),
        seq: ++seqCounter
      });
      return evaluate();
    },
    unregister(id: string) {
      items.delete(id);
      return evaluate();
    },
    evaluate
  };
}

/**
 * RTL and mixed-script loading layout helper (F40).
 * Sets logical HTML `dir` and `<bdi>` isolation without altering animation `direction`.
 */
export function applyRtlLayout(
  element: HTMLElement,
  options: { dir: 'rtl' | 'ltr' | 'auto'; progressMirrored?: boolean; captionText?: string }
): void {
  element.setAttribute('dir', options.dir);
  element.style.textAlign = 'start';
  if (options.progressMirrored !== undefined) {
    element.setAttribute('data-wavelo-progress-dir', options.progressMirrored ? 'rtl' : 'ltr');
  }
  if (options.captionText !== undefined) {
    const bdi = element.ownerDocument.createElement('bdi');
    bdi.textContent = options.captionText;
    element.appendChild(bdi);
  }
}
