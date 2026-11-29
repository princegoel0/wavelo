import type { LoadingStatus } from './types.js';

export interface TaskRegistration {
  weight?: number;
  total?: number;
}

export interface TaskGroupSnapshot {
  busy: boolean;
  pendingCount: number;
  completedCount: number;
  failedCount: number;
  cancelledCount: number;
  totalCount: number;
  indeterminate: boolean;
  percent: number | undefined;
  partialPercent: number | undefined;
  disposed: boolean;
}

export interface TaskGroup {
  getSnapshot: () => TaskGroupSnapshot;
  subscribe: (listener: (snapshot: TaskGroupSnapshot) => void) => () => void;
  register: (id: string, options?: TaskRegistration) => void;
  start: (id: string, options?: TaskRegistration) => void;
  update: (id: string, completed: number, total?: number) => void;
  complete: (id: string) => void;
  fail: (id: string, error?: unknown) => void;
  cancel: (id: string) => void;
  remove: (id: string) => void;
  reset: () => void;
  dispose: () => void;
}

interface InternalTask {
  weight: number;
  completed: number;
  total: number | undefined;
  status: LoadingStatus;
}

function assertValidWeight(weight: number): number {
  if (!Number.isFinite(weight) || weight <= 0) {
    throw new RangeError(`Task weight must be a positive finite number; received ${weight}`);
  }
  return weight;
}

function sanitizeTotal(total: number | undefined): number | undefined {
  if (total === undefined) return undefined;
  if (!Number.isFinite(total) || total <= 0) return undefined;
  return total;
}

function computeSnapshot(tasks: Map<string, InternalTask>, disposed: boolean): TaskGroupSnapshot {
  let pendingCount = 0;
  let completedCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;
  let knownWeightSum = 0;
  let knownWeightedFraction = 0;
  let hasUnknownProgress = false;

  for (const task of tasks.values()) {
    if (task.status === 'pending') pendingCount++;
    else if (task.status === 'success') completedCount++;
    else if (task.status === 'error') failedCount++;
    else if (task.status === 'cancelled') cancelledCount++;

    if (task.total !== undefined) {
      const fraction = task.status === 'success' ? 1 : Math.max(0, Math.min(1, task.completed / task.total));
      knownWeightSum += task.weight;
      knownWeightedFraction += task.weight * fraction;
    } else if (task.status !== 'cancelled') {
      hasUnknownProgress = true;
    }
  }

  const partialPercent = knownWeightSum > 0 ? Math.round((knownWeightedFraction / knownWeightSum) * 100) : undefined;
  const indeterminate = tasks.size === 0 || hasUnknownProgress || partialPercent === undefined;

  return {
    busy: pendingCount > 0,
    pendingCount,
    completedCount,
    failedCount,
    cancelledCount,
    totalCount: tasks.size,
    indeterminate,
    percent: indeterminate ? undefined : partialPercent,
    partialPercent,
    disposed
  };
}

/**
 * Scoped task group and weighted progress aggregator (F03).
 * Tracks multiple independent operations without scheduling the underlying work.
 */
export function createTaskGroup(): TaskGroup {
  const tasks = new Map<string, InternalTask>();
  const listeners = new Set<(snapshot: TaskGroupSnapshot) => void>();
  let disposed = false;
  let snapshot = computeSnapshot(tasks, false);

  const emit = () => {
    snapshot = computeSnapshot(tasks, disposed);
    if (disposed) return;
    for (const listener of [...listeners]) {
      listener(snapshot);
    }
  };

  const upsert = (id: string, status: LoadingStatus, options: TaskRegistration = {}) => {
    if (disposed) return;
    const existing = tasks.get(id);
    const weight = options.weight !== undefined ? assertValidWeight(options.weight) : (existing?.weight ?? 1);
    const total = options.total !== undefined ? sanitizeTotal(options.total) : existing?.total;
    tasks.set(id, {
      weight,
      completed: existing?.completed ?? 0,
      total,
      status
    });
    emit();
  };

  const settleTask = (id: string, status: 'success' | 'error' | 'cancelled') => {
    if (disposed) return;
    const task = tasks.get(id);
    if (!task || task.status === status) return;
    task.status = status;
    if (status === 'success' && task.total !== undefined) {
      task.completed = task.total;
    }
    emit();
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    register: (id, options) => upsert(id, 'idle', options),
    start: (id, options) => upsert(id, 'pending', options),
    update: (id, completed, total) => {
      if (disposed) return;
      const task = tasks.get(id);
      if (!task) return;
      if (total !== undefined) task.total = sanitizeTotal(total);
      if (Number.isFinite(completed) && completed >= 0) {
        task.completed = completed;
      }
      emit();
    },
    complete: (id) => settleTask(id, 'success'),
    fail: (id) => settleTask(id, 'error'),
    cancel: (id) => settleTask(id, 'cancelled'),
    remove: (id) => {
      if (disposed || !tasks.delete(id)) return;
      emit();
    },
    reset: () => {
      if (disposed) return;
      tasks.clear();
      emit();
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      tasks.clear();
      listeners.clear();
      snapshot = computeSnapshot(tasks, true);
    }
  };
}
