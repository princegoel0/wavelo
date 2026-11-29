import type { LoadingController, OperationContext, TimerScheduler } from './types.js';

export interface StallSnapshot {
  stalled: boolean;
  reason: string | undefined;
  deadlineMs: number | undefined;
}

/**
 * Stall explanation & recovery monitor (F35).
 * Distinguishes elapsed slowness from lack of observed progress updates.
 */
export function createStallMonitor(
  controller: LoadingController,
  options: { stallTimeoutMs?: number; scheduler?: TimerScheduler } = {}
) {
  const stallTimeoutMs = Math.max(100, options.stallTimeoutMs ?? 5000);
  const scheduler = options.scheduler ?? {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id) => globalThis.clearTimeout(id),
    now: () => Date.now()
  };

  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastOpId = -1;
  let lastProgressVal: number | undefined;
  let snapshot: StallSnapshot = { stalled: false, reason: undefined, deadlineMs: undefined };
  const listeners = new Set<(s: StallSnapshot) => void>();

  const emit = (next: StallSnapshot) => {
    snapshot = next;
    for (const l of [...listeners]) l(snapshot);
  };

  const clearTimer = () => {
    if (timer !== null) {
      scheduler.clearTimeout(timer);
      timer = null;
    }
  };

  const arm = (opId: number) => {
    clearTimer();
    timer = scheduler.setTimeout(() => {
      timer = null;
      const snap = controller.getSnapshot();
      if (snap.pending && snap.operationId === opId) {
        emit({
          stalled: true,
          reason: snapshot.reason ?? 'Progress updates not received',
          deadlineMs: snapshot.deadlineMs
        });
      }
    }, stallTimeoutMs);
  };

  // Initialize from the controller's current state: an operation that is already
  // pending (frozen) when the monitor is constructed starts its observation
  // window now instead of waiting for a future emission that may never arrive.
  const initial = controller.getSnapshot();
  lastOpId = initial.operationId;
  lastProgressVal = initial.progress.value;
  if (initial.pending && !initial.disposed) {
    arm(initial.operationId);
  }

  const unsub = controller.subscribe((snap) => {
    if (!snap.pending) {
      clearTimer();
      if (snapshot.stalled || snapshot.reason !== undefined) {
        emit({ stalled: false, reason: undefined, deadlineMs: undefined });
      }
      lastOpId = snap.operationId;
      lastProgressVal = snap.progress.value;
      return;
    }
    if (snap.operationId !== lastOpId) {
      lastOpId = snap.operationId;
      lastProgressVal = snap.progress.value;
      emit({ stalled: false, reason: undefined, deadlineMs: undefined });
      arm(snap.operationId);
      return;
    }
    if (snap.progress.value !== lastProgressVal) {
      lastProgressVal = snap.progress.value;
      if (snapshot.stalled) emit({ stalled: false, reason: undefined, deadlineMs: undefined });
      arm(snap.operationId);
    }
  });

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: (s: StallSnapshot) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setReason(reason: string, deadlineMs?: number) {
      emit({ stalled: true, reason, deadlineMs });
    },
    dispose() {
      clearTimer();
      unsub();
      listeners.clear();
    }
  };
}

export type WorkerProgressMessageType = 'progress' | 'complete' | 'error' | 'cancel';

export interface WorkerProgressEnvelope {
  v: 1;
  operationId: number;
  seq: number;
  type: WorkerProgressMessageType;
  value?: number;
  max?: number;
}

export interface MessagePortLike {
  addEventListener: (type: 'message', listener: (event: { data: unknown }) => void) => void;
  removeEventListener: (type: 'message', listener: (event: { data: unknown }) => void) => void;
}

export interface WorkerCancelRequest {
  operationId: number | null;
}

export interface WorkerProgressBridgeOptions {
  /**
   * Explicit operation to bridge. Defaults to the controller's current pending
   * operation (if any). The bridge never starts or disposes an operation itself.
   */
  operation?: OperationContext;
  /**
   * Bounded progress application rate. Within one window only the latest
   * buffered value is applied. Default 50ms; 0 applies every valid update.
   */
  coalesceMs?: number;
  /** Timer scheduler for the coalescing window (defaults to real timers). */
  scheduler?: TimerScheduler;
  /** Convenience callback fired on `requestCancel()`, equivalent to subscribing via `onCancelRequest`. */
  onCancelRequest?: (request: WorkerCancelRequest) => void;
}

export interface WorkerProgressBridge {
  /** Id of the currently bridged operation, or null when detached. */
  readonly operationId: number | null;
  /** True while a cancellation has been requested but not yet acknowledged by an inbound `cancel` envelope. */
  readonly cancelRequested: boolean;
  /** (Re)bind to an explicit operation or the controller's current pending one; resets sequence and coalescing state. */
  attach: (operation?: OperationContext) => number | null;
  /** Apply the buffered progress update immediately. */
  flush: () => void;
  /**
   * Emit an explicit cancellation request so the application can forward it over
   * its worker channel. Cancellation is a request until the worker acknowledges
   * with a `cancel` envelope; the bridged operation is not settled here.
   */
  requestCancel: () => void;
  onCancelRequest: (listener: (request: WorkerCancelRequest) => void) => () => void;
  dispose: () => void;
}

/**
 * Worker progress bridge (F36).
 * Validates versioned envelopes, rejects stale operationIds and out-of-order seq
 * numbers, coalesces progress updates to a bounded application rate, and never
 * starts or disposes the application-owned controller as a side effect.
 * Construction bridges the supplied operation or the controller's current pending
 * operation; when neither exists, messages are rejected until `attach()` binds one.
 * Transport cancellation is surfaced as an explicit request event rather than
 * pretended to be acknowledged: only an inbound `cancel` envelope settles the
 * operation as cancelled. Releasing the bridge removes port listeners and timers
 * only — the application's worker, controller, and in-flight operation survive.
 */
export function createWorkerProgressBridge(
  port: MessagePortLike,
  controller: LoadingController,
  options: WorkerProgressBridgeOptions = {}
): WorkerProgressBridge {
  const scheduler = options.scheduler ?? {
    setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
    clearTimeout: (id) => globalThis.clearTimeout(id),
    now: () => Date.now()
  };
  const coalesceMs =
    options.coalesceMs !== undefined && Number.isFinite(options.coalesceMs) && options.coalesceMs >= 0
      ? options.coalesceMs
      : 50;

  let op: OperationContext | null = options.operation ?? controller.getCurrentOperation();
  let lastSeq = 0;
  let cancelRequested = false;
  let buffered: { value: number; max?: number } | null = null;
  let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
  const cancelListeners = new Set<(request: WorkerCancelRequest) => void>();

  const clearCoalesce = () => {
    if (coalesceTimer !== null) {
      scheduler.clearTimeout(coalesceTimer);
      coalesceTimer = null;
    }
  };

  const flushBuffer = () => {
    clearCoalesce();
    if (buffered && op?.isCurrent()) {
      op.setProgress(buffered.value, buffered.max);
    }
    buffered = null;
  };

  const discardBuffer = () => {
    clearCoalesce();
    buffered = null;
  };

  const classifyMessage = (raw: Partial<WorkerProgressEnvelope>) => {
    if (raw.type === 'progress' && typeof raw.value === 'number' && Number.isFinite(raw.value)) {
      const max = typeof raw.max === 'number' && Number.isFinite(raw.max) && raw.max > 0 ? raw.max : undefined;
      return { kind: 'progress' as const, value: raw.value, max };
    }
    if (raw.type === 'complete') return { kind: 'complete' as const };
    if (raw.type === 'error') return { kind: 'error' as const };
    if (raw.type === 'cancel') return { kind: 'cancel' as const };
    return null;
  };

  const onMessage = (event: { data: unknown }) => {
    const raw = event.data as Partial<WorkerProgressEnvelope> | null;
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return;
    if (!op) return;
    if (typeof raw.operationId !== 'number' || raw.operationId !== op.id) return;
    if (typeof raw.seq !== 'number' || !Number.isInteger(raw.seq) || raw.seq <= lastSeq) return;

    const message = classifyMessage(raw);
    if (!message) return;

    // Commit the sequence number only after the envelope is recognized as valid.
    lastSeq = raw.seq;

    if (message.kind === 'progress') {
      buffered = { value: message.value, max: message.max };
      if (coalesceMs === 0) {
        flushBuffer();
      } else if (coalesceTimer === null) {
        coalesceTimer = scheduler.setTimeout(() => {
          coalesceTimer = null;
          flushBuffer();
        }, coalesceMs);
      }
    } else if (message.kind === 'complete') {
      flushBuffer();
      op.succeed();
      op = null;
      cancelRequested = false;
    } else if (message.kind === 'error') {
      discardBuffer();
      op.fail(new Error('Worker reported operation error'));
      op = null;
      cancelRequested = false;
    } else {
      // Inbound acknowledgement (or worker-initiated cancellation): the transport
      // is now known-cancelled, so settle locally and clear the pending request.
      discardBuffer();
      op.cancel();
      op = null;
      cancelRequested = false;
    }
  };

  port.addEventListener('message', onMessage);

  return {
    get operationId() {
      return op ? op.id : null;
    },
    get cancelRequested() {
      return cancelRequested;
    },
    attach(operation) {
      discardBuffer();
      lastSeq = 0;
      cancelRequested = false;
      op = operation ?? controller.getCurrentOperation();
      return op ? op.id : null;
    },
    flush: flushBuffer,
    requestCancel() {
      cancelRequested = true;
      const request: WorkerCancelRequest = { operationId: op ? op.id : null };
      if (options.onCancelRequest) options.onCancelRequest(request);
      for (const listener of [...cancelListeners]) listener(request);
    },
    onCancelRequest(listener) {
      cancelListeners.add(listener);
      return () => cancelListeners.delete(listener);
    },
    dispose() {
      port.removeEventListener('message', onMessage);
      clearCoalesce();
      buffered = null;
      cancelListeners.clear();
      // Ownership stays with the application: no controller.dispose(), no op.cancel().
    }
  };
}

/**
 * Truthful progress smoother (F42).
 * Interpolates displayValue toward the latest confirmed value without ever exceeding it,
 * snapping immediately on reset/lower values and disabling smoothing under reduced motion.
 */
export function createTruthfulSmoother(options: { reducedMotion?: boolean; stepFactor?: number } = {}) {
  const stepFactor = Math.min(1, Math.max(0.05, options.stepFactor ?? 0.35));
  let confirmedValue: number | undefined;
  let displayValue: number | undefined;

  return {
    getDisplayValue: () => displayValue,
    getConfirmedValue: () => confirmedValue,
    push(nextValue: number | undefined): number | undefined {
      if (nextValue === undefined || !Number.isFinite(nextValue)) {
        confirmedValue = undefined;
        displayValue = undefined;
        return undefined;
      }
      confirmedValue = nextValue;
      if (options.reducedMotion || displayValue === undefined || nextValue < displayValue) {
        displayValue = nextValue;
        return displayValue;
      }
      const nextDisplay = displayValue + (nextValue - displayValue) * stepFactor;
      displayValue = Math.min(nextValue, Math.round(nextDisplay * 100) / 100);
      return displayValue;
    },
    tick(): number | undefined {
      if (confirmedValue === undefined || displayValue === undefined) return displayValue;
      if (options.reducedMotion || displayValue >= confirmedValue) {
        displayValue = confirmedValue;
        return displayValue;
      }
      const delta = confirmedValue - displayValue;
      displayValue = delta < 0.1 ? confirmedValue : Math.min(confirmedValue, displayValue + delta * stepFactor);
      return displayValue;
    },
    reset() {
      confirmedValue = undefined;
      displayValue = undefined;
    }
  };
}
