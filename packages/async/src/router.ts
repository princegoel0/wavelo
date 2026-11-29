import type { LoadingController, OperationContext } from './types.js';

export interface RouterBinding {
  beginNavigation: () => void;
  finishNavigation: () => void;
  cancelNavigation: () => void;
  dispose: () => void;
}

/**
 * Router navigation ownership binding (F17).
 * Prevents overlapping or cancelled navigations from prematurely finishing a newer route transition.
 */
export function bindRouterNavigation(controller: LoadingController): RouterBinding {
  let activeNav: OperationContext | null = null;

  return {
    beginNavigation() {
      activeNav = controller.start();
    },
    finishNavigation() {
      if (activeNav && activeNav.isCurrent()) {
        activeNav.succeed();
        activeNav = null;
      }
    },
    cancelNavigation() {
      if (activeNav && activeNav.isCurrent()) {
        activeNav.cancel();
        activeNav = null;
      }
    },
    dispose() {
      activeNav = null;
      controller.dispose();
    }
  };
}

export interface QueryStateLike {
  isPending?: boolean;
  isFetching?: boolean;
  isError?: boolean;
  error?: unknown;
}

/**
 * Maps data-fetching library state (e.g. TanStack Query / SWR) onto a LoadingController (F17).
 */
export function mapQueryState(
  controller: LoadingController,
  state: QueryStateLike
): { initialLoading: boolean; backgroundRefreshing: boolean } {
  const initialLoading = Boolean(state.isPending);
  const backgroundRefreshing = !initialLoading && Boolean(state.isFetching);
  if (initialLoading || backgroundRefreshing) {
    if (!controller.getSnapshot().pending) controller.start();
  } else if (state.isError) {
    const op = controller.getSnapshot().pending ? null : controller.start();
    op?.fail(state.error);
  } else if (controller.getSnapshot().pending) {
    controller.reset();
  }
  return { initialLoading, backgroundRefreshing };
}
