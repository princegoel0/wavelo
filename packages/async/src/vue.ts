import { getCurrentScope, onScopeDispose, shallowRef } from 'vue';
import type { ShallowRef } from 'vue';
import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

export interface UseVueLoadingControllerResult<T = unknown> {
  snapshot: ShallowRef<LoadingSnapshot<T>>;
  controller: LoadingController<T>;
  start: LoadingController<T>['start'];
  run: LoadingController<T>['run'];
  reset: LoadingController<T>['reset'];
  dispose: LoadingController<T>['dispose'];
}

export function useLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): UseVueLoadingControllerResult<T> {
  const controller = createLoadingController<T>(options);
  const snapshot = shallowRef<LoadingSnapshot<T>>(controller.getSnapshot());
  const unsubscribe = controller.subscribe((next) => {
    snapshot.value = next;
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      unsubscribe();
      controller.dispose();
    });
  }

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

export function useTaskGroup(): UseVueTaskGroupResult {
  const group = createTaskGroup();
  const snapshot = shallowRef<TaskGroupSnapshot>(group.getSnapshot());
  const unsubscribe = group.subscribe((next) => {
    snapshot.value = next;
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      unsubscribe();
      group.dispose();
    });
  }

  return { snapshot, group, dispose: group.dispose };
}
