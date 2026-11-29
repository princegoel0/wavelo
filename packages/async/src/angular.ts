import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupOptions, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

export interface Subscribable<V> {
  subscribe: (observer: ((value: V) => void) | { next: (value: V) => void }) => { unsubscribe: () => void };
}

export interface AngularLoadingController<T = unknown> extends Subscribable<LoadingSnapshot<T>> {
  getSnapshot: LoadingController<T>['getSnapshot'];
  getCurrentOperation: LoadingController<T>['getCurrentOperation'];
  start: LoadingController<T>['start'];
  run: LoadingController<T>['run'];
  reset: LoadingController<T>['reset'];
  destroy: LoadingController<T>['dispose'];
}

/**
 * Angular-friendly Observable-compatible controller wrapper (Angular 14+, no Signals required).
 */
export function createAngularLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): AngularLoadingController<T> {
  const controller = createLoadingController<T>(options);
  return {
    subscribe(observer) {
      const next = typeof observer === 'function' ? observer : (v: LoadingSnapshot<T>) => observer.next(v);
      next(controller.getSnapshot());
      const unsub = controller.subscribe(next);
      return { unsubscribe: unsub };
    },
    getSnapshot: controller.getSnapshot,
    getCurrentOperation: controller.getCurrentOperation,
    start: controller.start,
    run: controller.run,
    reset: controller.reset,
    destroy: controller.dispose
  };
}

export interface AngularTaskGroup extends Subscribable<TaskGroupSnapshot> {
  group: TaskGroup;
  destroy: TaskGroup['dispose'];
}

export function createAngularTaskGroup(options: TaskGroupOptions = {}): AngularTaskGroup {
  const group = createTaskGroup(options);
  return {
    group,
    subscribe(observer) {
      const next = typeof observer === 'function' ? observer : (v: TaskGroupSnapshot) => observer.next(v);
      next(group.getSnapshot());
      const unsub = group.subscribe(next);
      return { unsubscribe: unsub };
    },
    destroy: group.dispose
  };
}
