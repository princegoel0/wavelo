import type {
  LoadingController,
  LoadingControllerOptions,
  LoadingSnapshot,
  OperationContext,
  ProgressSnapshot,
  StartOperationOptions,
  TimerScheduler
} from './types.js';

const defaultScheduler: TimerScheduler = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
  now: () => Date.now()
};

function sanitizeNonNegative(value: number | undefined, fallback = 0): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < 0) return fallback;
  return value;
}

function buildProgress(value: number | undefined, max: number): ProgressSnapshot {
  if (value === undefined || !Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return { value: undefined, max: max > 0 && Number.isFinite(max) ? max : 100, percent: undefined, indeterminate: true };
  }
  const clamped = Math.max(0, Math.min(max, value));
  return {
    value: clamped,
    max,
    percent: Math.round((clamped / max) * 100),
    indeterminate: false
  };
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  );
}

/**
 * Headless async operation controller (F01 + F02).
 * Owns latest-operation identity, cancellation vs failure, and anti-flicker visibility timing.
 * Framework-independent and DOM-free; schedules no timers until an operation starts.
 */
export function createLoadingController<T = unknown>(
  options: LoadingControllerOptions = {}
): LoadingController<T> {
  const showDelay = sanitizeNonNegative(options.showDelay, 0);
  const minVisible = sanitizeNonNegative(options.minVisible, 0);
  const slowThreshold = options.slowThreshold !== undefined ? sanitizeNonNegative(options.slowThreshold, 0) : undefined;
  const scheduler = options.scheduler ?? defaultScheduler;

  const listeners = new Set<(snapshot: LoadingSnapshot<T>) => void>();
  let nextId = 0;
  let activeAbort: AbortController | null = null;
  let activeContext: OperationContext<T> | null = null;
  let externalCleanup: (() => void) | null = null;
  let showTimer: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let slowTimer: ReturnType<typeof setTimeout> | null = null;
  let visibleSince: number | null = null;

  let snapshot: LoadingSnapshot<T> = {
    operationId: 0,
    status: 'idle',
    pending: false,
    visible: false,
    isSlow: false,
    progress: buildProgress(undefined, 100),
    data: undefined,
    error: undefined,
    disposed: false
  };
  // Every state change bumps this, so a multi-step transition can tell whether one of its
  // own notifications re-entered the controller (a listener that calls start/reset/dispose).
  let stateVersion = 0;

  const clearTimers = () => {
    if (showTimer !== null) {
      scheduler.clearTimeout(showTimer);
      showTimer = null;
    }
    if (hideTimer !== null) {
      scheduler.clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (slowTimer !== null) {
      scheduler.clearTimeout(slowTimer);
      slowTimer = null;
    }
  };

  const cleanupExternal = () => {
    if (externalCleanup) {
      externalCleanup();
      externalCleanup = null;
    }
  };

  /**
   * Publishes `next` and reports whether the notification came back untouched. A false
   * return means a listener called start/reset/dispose on this controller while it was
   * being notified, so whatever the listener did owns the state now.
   */
  const emit = (next: LoadingSnapshot<T>) => {
    snapshot = next;
    const version = ++stateVersion;
    if (!snapshot.disposed) {
      for (const listener of [...listeners]) {
        listener(snapshot);
      }
    }
    return stateVersion === version;
  };

  const hidePresentation = () => {
    if (hideTimer !== null) {
      scheduler.clearTimeout(hideTimer);
      hideTimer = null;
    }
    if (snapshot.visible) {
      visibleSince = null;
      emit({ ...snapshot, visible: false });
    }
  };

  const settle = (
    id: number,
    status: 'success' | 'error' | 'cancelled',
    payload: { data?: T; error?: unknown }
  ) => {
    if (snapshot.disposed || id !== snapshot.operationId || !snapshot.pending) return;
    cleanupExternal();
    activeAbort = null;
    activeContext = null;
    if (showTimer !== null) {
      scheduler.clearTimeout(showTimer);
      showTimer = null;
    }
    if (slowTimer !== null) {
      scheduler.clearTimeout(slowTimer);
      slowTimer = null;
    }

    let nextVisible = snapshot.visible;
    if (nextVisible) {
      if (minVisible <= 0 || visibleSince === null) {
        nextVisible = false;
        visibleSince = null;
      } else {
        const elapsed = Math.max(0, scheduler.now() - visibleSince);
        const remaining = minVisible - elapsed;
        if (remaining <= 0) {
          nextVisible = false;
          visibleSince = null;
        } else {
          hideTimer = scheduler.setTimeout(() => {
            hideTimer = null;
            if (!snapshot.pending && !snapshot.disposed) {
              hidePresentation();
            }
          }, remaining);
        }
      }
    }

    emit({
      ...snapshot,
      status,
      pending: false,
      visible: nextVisible,
      isSlow: false,
      data: status === 'success' ? payload.data : snapshot.data,
      error: status === 'error' ? payload.error : undefined
    });
  };

  const start = (startOptions: StartOperationOptions = {}): OperationContext<T> => {
    if (snapshot.disposed) {
      const noopController = new AbortController();
      return {
        id: snapshot.operationId,
        signal: noopController.signal,
        isCurrent: () => false,
        setProgress: () => {},
        succeed: () => {},
        fail: () => {},
        cancel: () => {}
      };
    }

    clearTimers();
    cleanupExternal();
    // Visual timing state is per-operation: a new current operation must derive
    // `visible`/`isSlow` and the minVisible window from its own timeline, never
    // inherit a partially consumed window from the superseded operation.
    visibleSince = null;
    activeContext = null;
    if (activeAbort) {
      activeAbort.abort();
    }

    const id = ++nextId;
    const abortController = new AbortController();
    activeAbort = abortController;

    const externalSignal = startOptions.signal;
    if (externalSignal?.aborted) {
      abortController.abort(externalSignal.reason);
      snapshot = {
        ...snapshot,
        operationId: id,
        status: 'cancelled',
        pending: false,
        visible: false,
        isSlow: false,
        progress: buildProgress(startOptions.value, startOptions.max ?? 100),
        error: undefined
      };
      emit(snapshot);
      return {
        id,
        signal: abortController.signal,
        isCurrent: () => !snapshot.disposed && snapshot.operationId === id,
        setProgress: () => {},
        succeed: () => {},
        fail: () => {},
        cancel: () => {}
      };
    }

    if (externalSignal) {
      const onAbort = () => {
        abortController.abort(externalSignal.reason);
        settle(id, 'cancelled', {});
      };
      externalSignal.addEventListener('abort', onAbort, { once: true });
      externalCleanup = () => externalSignal.removeEventListener('abort', onAbort);
    }

    const initialVisible = showDelay === 0 || snapshot.visible;
    if (initialVisible) {
      visibleSince = scheduler.now();
    }

    const isCurrent = () => !snapshot.disposed && snapshot.operationId === id;

    const context: OperationContext<T> = {
      id,
      signal: abortController.signal,
      isCurrent,
      setProgress: (value: number, max?: number) => {
        if (!isCurrent() || !snapshot.pending) return;
        emit({ ...snapshot, progress: buildProgress(value, max ?? snapshot.progress.max) });
      },
      succeed: (data?: T) => settle(id, 'success', { data }),
      fail: (error: unknown) => settle(id, 'error', { error }),
      cancel: () => {
        if (!isCurrent() || !snapshot.pending) return;
        abortController.abort();
        settle(id, 'cancelled', {});
      }
    };
    activeContext = context;

    const owned = emit({
      ...snapshot,
      operationId: id,
      status: 'pending',
      pending: true,
      visible: initialVisible,
      isSlow: slowThreshold === 0,
      progress: buildProgress(startOptions.value, startOptions.max ?? 100),
      error: undefined
    });

    // A listener that started, reset or disposed the controller during the notification
    // above owns the state now. Arming this operation's timers would resurrect it.
    if (!owned) return context;

    if (!initialVisible && showDelay > 0) {
      showTimer = scheduler.setTimeout(() => {
        showTimer = null;
        if (!snapshot.disposed && snapshot.operationId === id && snapshot.pending && !snapshot.visible) {
          visibleSince = scheduler.now();
          emit({ ...snapshot, visible: true });
        }
      }, showDelay);
    }

    if (slowThreshold !== undefined && slowThreshold > 0) {
      slowTimer = scheduler.setTimeout(() => {
        slowTimer = null;
        if (!snapshot.disposed && snapshot.operationId === id && snapshot.pending && !snapshot.isSlow) {
          emit({ ...snapshot, isSlow: true });
        }
      }, slowThreshold);
    }

    return context;
  };

  const run = async <R = T>(
    task: (ctx: OperationContext<R>) => Promise<R>,
    runOptions?: StartOperationOptions
  ): Promise<R | undefined> => {
    const ctx = start(runOptions) as unknown as OperationContext<R>;
    if (ctx.signal.aborted) return undefined;
    try {
      const result = await task(ctx);
      if (ctx.signal.aborted) {
        ctx.cancel();
        return undefined;
      }
      ctx.succeed(result);
      return ctx.isCurrent() ? result : undefined;
    } catch (error) {
      if (ctx.signal.aborted || isAbortError(error)) {
        ctx.cancel();
        return undefined;
      }
      ctx.fail(error);
      if (ctx.isCurrent()) throw error;
      return undefined;
    }
  };

  const reset = () => {
    if (snapshot.disposed) return;
    clearTimers();
    cleanupExternal();
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    activeContext = null;
    visibleSince = null;
    emit({
      operationId: snapshot.operationId,
      status: 'idle',
      pending: false,
      visible: false,
      isSlow: false,
      progress: buildProgress(undefined, 100),
      data: undefined,
      error: undefined,
      disposed: false
    });
  };

  const dispose = () => {
    if (snapshot.disposed) return;
    clearTimers();
    cleanupExternal();
    if (activeAbort) {
      activeAbort.abort();
      activeAbort = null;
    }
    activeContext = null;
    visibleSince = null;
    // One terminal notification, then the listener set is gone: a subscriber that is still
    // attached when the controller is disposed has to learn the presentation ended, or it
    // keeps a visible spinner (and the DOM nodes behind it) that nothing will ever clear.
    const final: LoadingSnapshot<T> = {
      ...snapshot,
      pending: false,
      visible: false,
      isSlow: false,
      disposed: true
    };
    const notify = [...listeners];
    listeners.clear();
    snapshot = final;
    stateVersion += 1;
    for (const listener of notify) {
      listener(final);
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      if (snapshot.disposed) return () => {};
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getCurrentOperation: () => (snapshot.pending && !snapshot.disposed ? activeContext : null),
    start,
    run,
    reset,
    dispose
  };
}
