import type { LoadingController, TimerScheduler } from './types.js';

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

export interface WorkerProgressEnvelope {
  v: 1;
  operationId: number;
  seq: number;
  type: 'progress' | 'complete' | 'error';
  value?: number;
  max?: number;
}

export interface MessagePortLike {
  addEventListener: (type: 'message', listener: (event: { data: unknown }) => void) => void;
  removeEventListener: (type: 'message', listener: (event: { data: unknown }) => void) => void;
}

/**
 * Worker progress bridge (F36).
 * Validates versioned envelopes, rejects stale operationIds and out-of-order seq numbers,
 * and never terminates an application-owned worker on release.
 */
export function createWorkerProgressBridge(port: MessagePortLike, controller: LoadingController) {
  let op = controller.start();
  let lastSeq = 0;

  const onMessage = (event: { data: unknown }) => {
    const raw = event.data as Partial<WorkerProgressEnvelope> | null;
    if (!raw || typeof raw !== 'object' || raw.v !== 1) return;
    if (typeof raw.operationId !== 'number' || raw.operationId !== op.id) return;
    if (typeof raw.seq !== 'number' || !Number.isInteger(raw.seq) || raw.seq <= lastSeq) return;
    lastSeq = raw.seq;

    if (raw.type === 'progress' && typeof raw.value === 'number' && Number.isFinite(raw.value)) {
      op.setProgress(raw.value, typeof raw.max === 'number' && raw.max > 0 ? raw.max : undefined);
    } else if (raw.type === 'complete') {
      op.succeed();
    } else if (raw.type === 'error') {
      op.fail(new Error('Worker reported operation error'));
    }
  };

  port.addEventListener('message', onMessage);
  return {
    operationId: op.id,
    restart() {
      op = controller.start();
      lastSeq = 0;
      return op.id;
    },
    dispose() {
      port.removeEventListener('message', onMessage);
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
