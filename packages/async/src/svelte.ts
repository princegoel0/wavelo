import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupOptions, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

export type Subscriber<V> = (value: V, invalidate?: () => void) => void;

export interface LoadingStore<T = unknown> {
  subscribe: (run: Subscriber<LoadingSnapshot<T>>, invalidate?: () => void) => () => void;
  getSnapshot: LoadingController<T>['getSnapshot'];
  getCurrentOperation: LoadingController<T>['getCurrentOperation'];
  start: LoadingController<T>['start'];
  run: LoadingController<T>['run'];
  reset: LoadingController<T>['reset'];
  dispose: LoadingController<T>['dispose'];
}

export function createLoadingStore<T = unknown>(
  options: LoadingControllerOptions = {}
): LoadingStore<T> {
  const controller = createLoadingController<T>(options);
  return {
    subscribe(run, invalidate) {
      run(controller.getSnapshot(), invalidate);
      const unsubscribe = controller.subscribe((snapshot) => {
        run(snapshot, invalidate);
        invalidate?.();
      });
      return unsubscribe;
    },
    getSnapshot: controller.getSnapshot,
    getCurrentOperation: controller.getCurrentOperation,
    start: controller.start,
    run: controller.run,
    reset: controller.reset,
    dispose: controller.dispose
  };
}

export interface TaskGroupStore {
  subscribe: (run: Subscriber<TaskGroupSnapshot>, invalidate?: () => void) => () => void;
  getSnapshot: TaskGroup['getSnapshot'];
  register: TaskGroup['register'];
  start: TaskGroup['start'];
  update: TaskGroup['update'];
  complete: TaskGroup['complete'];
  fail: TaskGroup['fail'];
  cancel: TaskGroup['cancel'];
  remove: TaskGroup['remove'];
  reset: TaskGroup['reset'];
  dispose: TaskGroup['dispose'];
}

export function createTaskGroupStore(options: TaskGroupOptions = {}): TaskGroupStore {
  const group = createTaskGroup(options);
  return {
    subscribe(run, invalidate) {
      run(group.getSnapshot(), invalidate);
      const unsubscribe = group.subscribe((snapshot) => {
        run(snapshot, invalidate);
        invalidate?.();
      });
      return unsubscribe;
    },
    getSnapshot: group.getSnapshot,
    register: group.register,
    start: group.start,
    update: group.update,
    complete: group.complete,
    fail: group.fail,
    cancel: group.cancel,
    remove: group.remove,
    reset: group.reset,
    dispose: group.dispose
  };
}
