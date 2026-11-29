import { createLoadingController } from './controller.js';
import type { LoadingController, LoadingStatus } from './types.js';
import type { FakeClock } from './testing.js';

export interface HandoffSnapshot {
  v: 1;
  jobRef: string;
  stageId?: string;
  percent?: number;
  userScope?: string;
  expiresAt: number;
}

/**
 * Long-running job presentation handoff (F37).
 * Stores only opaque jobRef, known stage, and expiry — never Promises, timers, tokens, or payloads.
 */
export function createHandoffSnapshot(input: {
  jobRef: string;
  stageId?: string;
  percent?: number;
  userScope?: string;
  ttlMs?: number;
  now?: () => number;
}): string {
  const now = input.now ?? (() => Date.now());
  const snapshot: HandoffSnapshot = {
    v: 1,
    jobRef: String(input.jobRef),
    ...(input.stageId ? { stageId: String(input.stageId) } : {}),
    ...(typeof input.percent === 'number' && Number.isFinite(input.percent) ? { percent: input.percent } : {}),
    ...(input.userScope ? { userScope: String(input.userScope) } : {}),
    expiresAt: now() + Math.max(1000, input.ttlMs ?? 300_000)
  };
  return JSON.stringify(snapshot);
}

export function restoreHandoffSnapshot(
  raw: string,
  options: { userScope?: string; now?: () => number } = {}
): (HandoffSnapshot & { state: 'reconnecting' }) | null {
  const now = options.now ?? (() => Date.now());
  try {
    const parsed = JSON.parse(raw) as Partial<HandoffSnapshot>;
    if (!parsed || parsed.v !== 1 || typeof parsed.jobRef !== 'string' || typeof parsed.expiresAt !== 'number') {
      return null;
    }
    if (now() > parsed.expiresAt) return null;
    if (options.userScope && parsed.userScope !== options.userScope) return null;
    return { ...(parsed as HandoffSnapshot), state: 'reconnecting' };
  } catch {
    return null;
  }
}

export interface TraceEvent {
  deltaMs: number;
  operationId: number;
  status: LoadingStatus;
  percent?: number;
}

export interface SessionTrace {
  v: 1;
  truncated: boolean;
  events: readonly TraceEvent[];
}

/**
 * Loading-session record and deterministic replay (F38).
 * Captures bounded state/progress transitions without payloads or URLs.
 */
export function createSessionRecorder(
  controller: LoadingController,
  options: { maxEvents?: number; now?: () => number } = {}
) {
  const maxEvents = Math.max(1, options.maxEvents ?? 200);
  const now = options.now ?? (() => Date.now());
  const events: TraceEvent[] = [];
  let lastAt = now();
  let truncated = false;

  const unsub = controller.subscribe((snap) => {
    if (events.length >= maxEvents) {
      truncated = true;
      return;
    }
    const t = now();
    events.push({
      deltaMs: Math.max(0, t - lastAt),
      operationId: snap.operationId,
      status: snap.status,
      ...(snap.progress.percent !== undefined ? { percent: snap.progress.percent } : {})
    });
    lastAt = t;
  });

  return {
    stop(): SessionTrace {
      unsub();
      return { v: 1, truncated, events: [...events] };
    }
  };
}

export function replaySession(trace: SessionTrace, clock: FakeClock): LoadingStatus[] {
  const ctrl = createLoadingController({ scheduler: clock });
  const observed: LoadingStatus[] = [];
  let activeOp = null as ReturnType<LoadingController['start']> | null;

  for (const evt of trace.events) {
    clock.advance(evt.deltaMs);
    if (evt.status === 'pending' && (!activeOp || !activeOp.isCurrent())) {
      activeOp = ctrl.start();
    } else if (evt.status === 'pending' && evt.percent !== undefined && activeOp) {
      activeOp.setProgress(evt.percent, 100);
    } else if (evt.status === 'success' && activeOp) {
      activeOp.succeed();
    } else if (evt.status === 'error' && activeOp) {
      activeOp.fail(new Error('replayed error'));
    } else if (evt.status === 'cancelled' && activeOp) {
      activeOp.cancel();
    }
    observed.push(ctrl.getSnapshot().status);
  }
  ctrl.dispose();
  return observed;
}

export interface CalibrationRecommendation {
  operationClass: string;
  sampleCount: number;
  p50Ms: number;
  p90Ms: number;
  suggestedShowDelayMs: number;
  suggestedSlowThresholdMs: number;
}

/**
 * Local timing calibration report (F39).
 * Separates completed vs cancelled/failed samples and omits recommendations below minSamples.
 */
export function createTimingCalibrator(options: { minSamples?: number; maxSamples?: number } = {}) {
  const minSamples = Math.max(3, options.minSamples ?? 5);
  const maxSamples = Math.max(minSamples, options.maxSamples ?? 200);
  const samples = new Map<string, number[]>();

  return {
    record(operationClass: string, durationMs: number, outcome: 'success' | 'error' | 'cancelled') {
      if (outcome !== 'success' || !Number.isFinite(durationMs) || durationMs < 0) return;
      const list = samples.get(operationClass) ?? [];
      if (list.length >= maxSamples) list.shift();
      list.push(durationMs);
      samples.set(operationClass, list);
    },
    recommend(operationClass: string): CalibrationRecommendation | null {
      const list = samples.get(operationClass);
      if (!list || list.length < minSamples) return null;
      const sorted = [...list].sort((a, b) => a - b);
      const p50Ms = sorted[Math.floor(sorted.length * 0.5)]!;
      const p90Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))]!;
      return {
        operationClass,
        sampleCount: sorted.length,
        p50Ms,
        p90Ms,
        suggestedShowDelayMs: Math.min(250, Math.round(p50Ms * 0.5)),
        suggestedSlowThresholdMs: Math.max(500, Math.round(p90Ms * 1.5))
      };
    },
    clear() {
      samples.clear();
    }
  };
}
