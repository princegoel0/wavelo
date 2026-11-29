import * as vue from 'vue';
import { shallowRef } from 'vue';
import type { ShallowRef } from 'vue';
import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupOptions, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

type VueLifecycle = {
  getCurrentScope?: () => unknown;
  onScopeDispose?: (cleanup: () => void) => void;
  getCurrentInstance?: () => unknown;
  onUnmounted?: (cleanup: () => void) => void;
};

function bindDisposal(cleanup: () => void): void {
  const api = vue as unknown as VueLifecycle;
  if (typeof api.onScopeDispose === 'function' && typeof api.getCurrentScope === 'function' && api.getCurrentScope()) {
    api.onScopeDispose(cleanup);
    return;
  }
  if (typeof api.onUnmounted === 'function' && typeof api.getCurrentInstance === 'function' && api.getCurrentInstance()) {
    api.onUnmounted(cleanup);
  }
}

export interface UseVueLoadingControllerResult<T = unknown> {
  snapshot: ShallowRef<LoadingSnapshot<T>>;
  controller: LoadingController<T>;
  start: LoadingController<T>['start'];
  run: LoadingController<T>['run'];
  reset: LoadingController<T>['reset'];
  dispose: LoadingController<T>['dispose'];
}

/**
 * Vue composable binding (F07).
 *
 * Disposal is bound to the effect scope or component instance that created the composable,
 * so an explicit `dispose()` call ends this object: the shallow ref stops updating and the
 * returned controller stays disposed. Unlike the React hook, there is no stable proxy to
 * rebind — a component that disposes early calls `useLoadingController` again.
 */
export function useLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): UseVueLoadingControllerResult<T> {
  const controller = createLoadingController<T>(options);
  const snapshot = shallowRef<LoadingSnapshot<T>>(controller.getSnapshot());
  const unsubscribe = controller.subscribe((next) => {
    snapshot.value = next;
  });

  bindDisposal(() => {
    unsubscribe();
    controller.dispose();
  });

  return {
    snapshot,
    controller,
    start: controller.start,
    run: controller.run,
    reset: controller.reset,
    dispose: controller.dispose
  };
}

export interface UseVueTaskGroupResult {
  snapshot: ShallowRef<TaskGroupSnapshot>;
  group: TaskGroup;
  dispose: TaskGroup['dispose'];
}

export function useTaskGroup(options: TaskGroupOptions = {}): UseVueTaskGroupResult {
  const group = createTaskGroup(options);
  const snapshot = shallowRef<TaskGroupSnapshot>(group.getSnapshot());
  const unsubscribe = group.subscribe((next) => {
    snapshot.value = next;
  });

  bindDisposal(() => {
    unsubscribe();
    group.dispose();
  });

  return { snapshot, group, dispose: group.dispose };
}
