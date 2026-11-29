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

export function useLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): UseLoadingControllerResult<T> {
  const controllerRef = useRef<LoadingController<T> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createLoadingController<T>(options);
  }
  const controller = controllerRef.current;
  const [snapshot, setSnapshot] = useState<LoadingSnapshot<T>>(() => controller.getSnapshot());

  useEffect(() => {
    const unsubscribe = controller.subscribe(setSnapshot);
    return () => {
      unsubscribe();
      controller.dispose();
    };
  }, [controller]);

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

export function useTaskGroup(): UseTaskGroupResult {
  const groupRef = useRef<TaskGroup | null>(null);
  if (!groupRef.current) {
    groupRef.current = createTaskGroup();
  }
  const group = groupRef.current;
  const [snapshot, setSnapshot] = useState<TaskGroupSnapshot>(() => group.getSnapshot());

  useEffect(() => {
    const unsubscribe = group.subscribe(setSnapshot);
    return () => {
      unsubscribe();
      group.dispose();
    };
  }, [group]);

  return { snapshot, group };
}
