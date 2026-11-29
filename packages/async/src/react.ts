'use client';

import { useEffect, useRef, useState } from 'react';
import { createLoadingController } from './controller.js';
import { createTaskGroup } from './group.js';
import type { TaskGroup, TaskGroupSnapshot } from './group.js';
import type { LoadingController, LoadingControllerOptions, LoadingSnapshot } from './types.js';

export interface UseLoadingControllerResult<T = unknown> {
  snapshot: LoadingSnapshot<T>;
  controller: LoadingController<T>;
  start: LoadingController<T>['start'];
  run: LoadingController<T>['run'];
  reset: LoadingController<T>['reset'];
}

/**
 * Stable public proxy around a ref-held controller.
 *
 * React 18/19 StrictMode simulates an unmount/remount cycle while preserving hook
 * state: the effect cleanup disposes the controller, then the effect runs again on
 * the same component instance. The proxy keeps a stable identity across that cycle
 * while the effect remount recreates the underlying controller when the previous
 * one was disposed, so operations started after the remount still emit.
 * Disposal never happens during render; calls made after the final unmount observe
 * the disposed controller and stay inert.
 */
function createControllerProxy<T>(
  innerRef: { current: LoadingController<T> | null },
  optionsRef: { current: LoadingControllerOptions }
): LoadingController<T> {
  const live = (): LoadingController<T> => {
    if (!innerRef.current) {
      innerRef.current = createLoadingController<T>(optionsRef.current);
    }
    return innerRef.current;
  };
  return {
    getSnapshot: () => live().getSnapshot(),
    subscribe: (listener) => live().subscribe(listener),
    getCurrentOperation: () => live().getCurrentOperation(),
    start: (startOptions) => live().start(startOptions),
    run: (task, runOptions) => live().run(task, runOptions),
    reset: () => live().reset(),
    dispose: () => live().dispose()
  };
}

export function useLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): UseLoadingControllerResult<T> {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const innerRef = useRef<LoadingController<T> | null>(null);
  const proxyRef = useRef<LoadingController<T> | null>(null);
  if (!proxyRef.current) {
    innerRef.current = createLoadingController<T>(options);
    proxyRef.current = createControllerProxy<T>(innerRef, optionsRef);
  }
  const controller = proxyRef.current;
  const [snapshot, setSnapshot] = useState<LoadingSnapshot<T>>(() => controller.getSnapshot());

  useEffect(() => {
    let inner = innerRef.current;
    if (!inner || inner.getSnapshot().disposed) {
      // StrictMode remount (or any re-run after disposal): rebuild the underlying
      // controller behind the stable proxy and resynchronize rendered state.
      inner = createLoadingController<T>(optionsRef.current);
      innerRef.current = inner;
      setSnapshot(inner.getSnapshot());
    }
    const unsubscribe = inner.subscribe(setSnapshot);
    const mountedController = inner;
    return () => {
      unsubscribe();
      mountedController.dispose();
    };
    // Intentionally no dependencies: the proxy identity is stable for the lifetime of
    // the component; remount handling recreates the inner controller above.
  }, []);

  return {
    snapshot,
    controller,
    start: controller.start,
    run: controller.run,
    reset: controller.reset
  };
}

export interface UseTaskGroupResult {
  snapshot: TaskGroupSnapshot;
  group: TaskGroup;
}

function createTaskGroupProxy(innerRef: { current: TaskGroup | null }): TaskGroup {
  const live = (): TaskGroup => {
    if (!innerRef.current) {
      innerRef.current = createTaskGroup();
    }
    return innerRef.current;
  };
  return {
    getSnapshot: () => live().getSnapshot(),
    subscribe: (listener) => live().subscribe(listener),
    register: (id, options) => live().register(id, options),
    start: (id, options) => live().start(id, options),
    update: (id, completed, total) => live().update(id, completed, total),
    complete: (id) => live().complete(id),
    fail: (id, error) => live().fail(id, error),
    cancel: (id) => live().cancel(id),
    remove: (id) => live().remove(id),
    reset: () => live().reset(),
    dispose: () => live().dispose()
  };
}

export function useTaskGroup(): UseTaskGroupResult {
  const innerRef = useRef<TaskGroup | null>(null);
  const proxyRef = useRef<TaskGroup | null>(null);
  if (!proxyRef.current) {
    innerRef.current = createTaskGroup();
    proxyRef.current = createTaskGroupProxy(innerRef);
  }
  const group = proxyRef.current;
  const [snapshot, setSnapshot] = useState<TaskGroupSnapshot>(() => group.getSnapshot());

  useEffect(() => {
    let inner = innerRef.current;
    if (!inner || inner.getSnapshot().disposed) {
      inner = createTaskGroup();
      innerRef.current = inner;
      setSnapshot(inner.getSnapshot());
    }
    const unsubscribe = inner.subscribe(setSnapshot);
    const mountedGroup = inner;
    return () => {
      unsubscribe();
      mountedGroup.dispose();
    };
    // Intentionally no dependencies: the proxy identity is stable for the lifetime of
    // the component; remount handling recreates the inner group above.
  }, []);

  return { snapshot, group };
}
