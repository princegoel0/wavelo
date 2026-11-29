'use client';

import { useEffect, useRef, useState } from 'react';
import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupOptions, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

export interface UseLoadingControllerResult<T = unknown> {
  snapshot: LoadingSnapshot<T>;
  controller: LoadingController<T>;
  start: LoadingController<T>['start'];
  run: LoadingController<T>['run'];
  reset: LoadingController<T>['reset'];
  dispose: LoadingController<T>['dispose'];
}

/**
 * Stable public proxy around a ref-held controller.
 *
 * React 18/19 StrictMode simulates an unmount/remount cycle while preserving hook state:
 * the effect cleanup disposes the controller, then the effect runs again on the same
 * component instance. The proxy keeps one identity across that cycle, and `ensure()`
 * replaces a disposed instance and reattaches every subscription the proxy handed out —
 * including subscriptions made outside the hook — so operations started after the remount
 * still reach their listeners. `stopped` is what separates the remount from the final
 * unmount: the effect clears it when it runs and sets it when it cleans up, so a call
 * made after the last unmount observes the disposed controller and stays inert instead of
 * silently building a new one nothing will ever render.
 */
function createControllerProxy<T>(
  innerRef: { current: LoadingController<T> | null },
  optionsRef: { current: LoadingControllerOptions },
  stoppedRef: { current: boolean }
): LoadingController<T> {
  type ProxySubscription = {
    listener: (snapshot: LoadingSnapshot<T>) => void;
    unsubscribe: () => void;
  };
  const subscriptions = new Set<ProxySubscription>();

  const ensure = (): LoadingController<T> => {
    if (!innerRef.current) {
      innerRef.current = createLoadingController<T>(optionsRef.current);
    } else if (!stoppedRef.current && innerRef.current.getSnapshot().disposed) {
      innerRef.current = createLoadingController<T>(optionsRef.current);
      for (const subscription of subscriptions) {
        subscription.unsubscribe();
        subscription.unsubscribe = innerRef.current.subscribe(subscription.listener);
      }
    }
    return innerRef.current;
  };

  return {
    getSnapshot: () => ensure().getSnapshot(),
    subscribe(listener) {
      const controller = ensure();
      const subscription: ProxySubscription = {
        listener,
        unsubscribe: controller.subscribe(listener)
      };
      subscriptions.add(subscription);
      return () => {
        subscription.unsubscribe();
        subscriptions.delete(subscription);
      };
    },
    getCurrentOperation: () => ensure().getCurrentOperation(),
    start: (startOptions) => ensure().start(startOptions),
    run: (task, runOptions) => ensure().run(task, runOptions),
    reset: () => ensure().reset(),
    dispose: () => {
      if (innerRef.current) innerRef.current.dispose();
    }
  };
}

export function useLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): UseLoadingControllerResult<T> {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const innerRef = useRef<LoadingController<T> | null>(null);
  const proxyRef = useRef<LoadingController<T> | null>(null);
  const stoppedRef = useRef(false);
  if (!proxyRef.current) {
    innerRef.current = createLoadingController<T>(options);
    proxyRef.current = createControllerProxy<T>(innerRef, optionsRef, stoppedRef);
  }
  const controller = proxyRef.current;
  const [snapshot, setSnapshot] = useState<LoadingSnapshot<T>>(() => controller.getSnapshot());

  useEffect(() => {
    stoppedRef.current = false;
    const unsubscribe = controller.subscribe(setSnapshot);
    return () => {
      unsubscribe();
      stoppedRef.current = true;
      controller.dispose();
    };
    // The proxy identity is stable for the lifetime of the component, so this effect runs
    // once per mount; the remount half of a StrictMode cycle is handled inside the proxy.
    // A `scheduler` that arrives with a later options object is not applied to the
    // controller built on the first render.
  }, [controller]);

  return {
    snapshot,
    controller,
    start: controller.start,
    run: controller.run,
    reset: controller.reset,
    dispose: controller.dispose
  };
}

export interface UseTaskGroupResult {
  snapshot: TaskGroupSnapshot;
  group: TaskGroup;
  dispose: TaskGroup['dispose'];
}

function createTaskGroupProxy(
  innerRef: { current: TaskGroup | null },
  optionsRef: { current: TaskGroupOptions },
  stoppedRef: { current: boolean },
  // A recreated group has an empty task set, and only a render can put that in state; the
  // hook hands the proxy its state setter so the remount path stays observable.
  onRemount: (group: TaskGroup) => void
): TaskGroup {
  type ProxySubscription = {
    listener: (snapshot: TaskGroupSnapshot) => void;
    unsubscribe: () => void;
  };
  const subscriptions = new Set<ProxySubscription>();

  const ensure = (): TaskGroup => {
    if (!innerRef.current) {
      innerRef.current = createTaskGroup(optionsRef.current);
    } else if (!stoppedRef.current && innerRef.current.getSnapshot().disposed) {
      innerRef.current = createTaskGroup(optionsRef.current);
      for (const subscription of subscriptions) {
        subscription.unsubscribe();
        subscription.unsubscribe = innerRef.current.subscribe(subscription.listener);
      }
      onRemount(innerRef.current);
    }
    return innerRef.current;
  };

  return {
    getSnapshot: () => ensure().getSnapshot(),
    subscribe(listener) {
      const group = ensure();
      const subscription: ProxySubscription = {
        listener,
        unsubscribe: group.subscribe(listener)
      };
      subscriptions.add(subscription);
      return () => {
        subscription.unsubscribe();
        subscriptions.delete(subscription);
      };
    },
    register: (id, options) => ensure().register(id, options),
    start: (id, options) => ensure().start(id, options),
    update: (id, completed, total) => ensure().update(id, completed, total),
    complete: (id) => ensure().complete(id),
    fail: (id, error) => ensure().fail(id, error),
    cancel: (id) => ensure().cancel(id),
    remove: (id) => ensure().remove(id),
    reset: () => ensure().reset(),
    dispose: () => {
      if (innerRef.current) innerRef.current.dispose();
    }
  };
}

export function useTaskGroup(options: TaskGroupOptions = {}): UseTaskGroupResult {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const innerRef = useRef<TaskGroup | null>(null);
  const proxyRef = useRef<TaskGroup | null>(null);
  const stoppedRef = useRef(false);
  const setSnapshotRef = useRef<((snapshot: TaskGroupSnapshot) => void) | null>(null);
  if (!proxyRef.current) {
    innerRef.current = createTaskGroup(options);
    proxyRef.current = createTaskGroupProxy(innerRef, optionsRef, stoppedRef, (group) => {
      setSnapshotRef.current?.(group.getSnapshot());
    });
  }
  const group = proxyRef.current;
  const [snapshot, setSnapshot] = useState<TaskGroupSnapshot>(() => group.getSnapshot());
  setSnapshotRef.current = setSnapshot;

  useEffect(() => {
    stoppedRef.current = false;
    const unsubscribe = group.subscribe(setSnapshot);
    return () => {
      unsubscribe();
      stoppedRef.current = true;
      group.dispose();
    };
    // The proxy identity is stable for the lifetime of the component; see the controller
    // hook above for the remount and final-unmount behavior this relies on.
  }, [group]);

  return { snapshot, group, dispose: group.dispose };
}
