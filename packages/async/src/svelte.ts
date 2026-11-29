import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

export interface LoadingStore<T = unknown> {
  subscribe: (run: (value: LoadingSnapshot<T>) => void) => () => void;
  getSnapshot: LoadingController<T>['getSnapshot'];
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
    subscribe(listener) {
      listener(controller.getSnapshot());
      return controller.subscribe(listener);
    },
    getSnapshot: controller.getSnapshot,
    start: controller.start,
    run: controller.run,
    reset: controller.reset,
    dispose: controller.dispose
  };
}

export interface TaskGroupStore {
  subscribe: (run: (value: TaskGroupSnapshot) => void) => () => void;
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

export function createTaskGroupStore(): TaskGroupStore {
  const group = createTaskGroup();
  return {
    subscribe(listener) {
      listener(group.getSnapshot());
      return group.subscribe(listener);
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
