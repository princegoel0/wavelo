import type { LoadingStatus } from './types.js';

export interface TaskRegistration {
  weight?: number;
  total?: number;
}

/**
 * Sanitized failure record exposed through `TaskGroupSnapshot.errors`.
 * Only the task id plus clipped `name`/`message` strings are retained; the
 * original error object (and any payloads attached to it) is never stored.
 */
export interface TaskFailureInfo {
  id: string;
  name: string;
  message: string;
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
  /** Sanitized failure summaries for tasks currently in the `error` state, in registration order. */
  errors: readonly TaskFailureInfo[];
  disposed: boolean;
}

export interface TaskGroupOptions {
  /**
   * How many failure summaries `TaskGroupSnapshot.errors` retains at once. Past the cap the
   * least recently failed task loses its summary; the task stays failed and still counts in
   * `failedCount`. Default 20, minimum 1.
   */
  maxRetainedFailures?: number;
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
  error?: { name: string; message: string };
  /** Monotonic failure counter, so the retention cap keeps the newest failures. */
  failureSeq?: number;
}

const MAX_FAILURE_NAME_LENGTH = 64;
const MAX_FAILURE_MESSAGE_LENGTH = 280;

function clipText(value: string, maxLength: number, fallback: string): string {
  const trimmed = typeof value === 'string' && value.length > 0 ? value : fallback;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

/**
 * Reduces an arbitrary failure value to bounded primitive strings so the snapshot
 * never retains error objects, attached payloads, or large message bodies.
 */
function sanitizeFailure(error: unknown): { name: string; message: string } {
  if (error === undefined) return { name: 'Error', message: 'Task failed' };
  if (typeof error === 'string') {
    return { name: 'Error', message: clipText(error, MAX_FAILURE_MESSAGE_LENGTH, 'Task failed') };
  }
  if (typeof error === 'object' && error !== null) {
    const record = error as { name?: unknown; message?: unknown };
    const name = typeof record.name === 'string' ? record.name : 'Error';
    const message = typeof record.message === 'string' ? record.message : describeUnknownFailure(error);
    return {
      name: clipText(name, MAX_FAILURE_NAME_LENGTH, 'Error'),
      message: clipText(message, MAX_FAILURE_MESSAGE_LENGTH, 'Task failed')
    };
  }
  return { name: 'Error', message: clipText(describeUnknownFailure(error), MAX_FAILURE_MESSAGE_LENGTH, 'Task failed') };
}

function describeUnknownFailure(error: unknown): string {
  try {
    return String(error);
  } catch {
    return 'Task failed';
  }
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
  const errors: TaskFailureInfo[] = [];

  for (const [id, task] of tasks.entries()) {
    if (task.status === 'pending') pendingCount++;
    else if (task.status === 'success') completedCount++;
    else if (task.status === 'error') {
      failedCount++;
      if (task.error) errors.push({ id, name: task.error.name, message: task.error.message });
    } else if (task.status === 'cancelled') cancelledCount++;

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
    errors,
    disposed
  };
}

/**
 * Scoped task group and weighted progress aggregator (F03).
 * Tracks multiple independent operations without scheduling the underlying work.
 *
 * Failure retention (F03 error reporting): `fail(id, error)` reduces the failure to
 * a bounded `TaskFailureInfo` (`name` clipped to 64 characters, `message` to 280).
 * Only these primitives are stored and exposed via `TaskGroupSnapshot.errors` in
 * registration order; the original error object is not referenced, so attached
 * payloads are released immediately. Re-`fail`ing a task replaces its summary,
 * settling a task otherwise (success/cancel), restarting it, `remove`, `reset`, and
 * `dispose` all drop its error entry, keeping retained failure data bounded by the
 * live task count. `maxRetainedFailures` (default 20) caps how many summaries are
 * kept at once; past the cap the least recently failed task loses its summary while
 * staying failed, so retention is bounded by the option and not by how many tasks failed.
 */
export function createTaskGroup(options: TaskGroupOptions = {}): TaskGroup {
  const maxRetainedFailures = Math.max(1, Math.floor(options.maxRetainedFailures ?? 20));
  const tasks = new Map<string, InternalTask>();
  const listeners = new Set<(snapshot: TaskGroupSnapshot) => void>();
  let disposed = false;
  let failureCounter = 0;
  let snapshot = computeSnapshot(tasks, false);

  // Retention is bounded to the most recently failed tasks: past the cap the older summaries
  // are dropped, and with them the strings they held. The tasks stay failed and still count
  // in failedCount, so the cap bounds what the snapshot carries, never what happened.
  const pruneRetention = () => {
    const failed = [...tasks.values()].filter((task) => task.error !== undefined);
    if (failed.length <= maxRetainedFailures) return;
    failed.sort((a, b) => (a.failureSeq ?? 0) - (b.failureSeq ?? 0));
    for (const task of failed.slice(0, failed.length - maxRetainedFailures)) {
      task.error = undefined;
      task.failureSeq = undefined;
    }
  };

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

  const settleTask = (id: string, status: 'success' | 'error' | 'cancelled', error?: unknown) => {
    if (disposed) return;
    const task = tasks.get(id);
    if (!task) return;
    if (status === 'error') {
      const info = sanitizeFailure(error);
      const unchanged = task.status === 'error' && task.error && task.error.name === info.name && task.error.message === info.message;
      if (unchanged) return;
      task.status = 'error';
      task.error = info;
      task.failureSeq = ++failureCounter;
      pruneRetention();
      emit();
      return;
    }
    if (task.status === status) return;
    task.status = status;
    task.error = undefined;
    task.failureSeq = undefined;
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
    fail: (id, error) => settleTask(id, 'error', error),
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
      // Same terminal-notification rule as the controller: a subscriber that is still
      // attached learns the group is empty and disposed instead of holding a busy state.
      const final = computeSnapshot(tasks, true);
      const notify = [...listeners];
      listeners.clear();
      snapshot = final;
      for (const listener of notify) {
        listener(final);
      }
    }
  };
}
