export type LoadingStatus = 'idle' | 'pending' | 'success' | 'error' | 'cancelled';

export interface ProgressSnapshot {
  value: number | undefined;
  max: number;
  percent: number | undefined;
  indeterminate: boolean;
}

export interface LoadingSnapshot<T = unknown> {
  operationId: number;
  status: LoadingStatus;
  pending: boolean;
  visible: boolean;
  isSlow: boolean;
  progress: ProgressSnapshot;
  data: T | undefined;
  error: unknown;
  disposed: boolean;
}

export interface TimerScheduler {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
  now: () => number;
}

export interface LoadingControllerOptions {
  /** Milliseconds to wait before `visible` becomes true (anti-flicker). Default: 0. */
  showDelay?: number;
  /** Minimum milliseconds `visible` stays true once shown. Default: 0. */
  minVisible?: number;
  /** Milliseconds after start before `isSlow` becomes true. */
  slowThreshold?: number;
  /** Custom timer scheduler for deterministic testing. */
  scheduler?: TimerScheduler;
}

export interface StartOperationOptions {
  signal?: AbortSignal;
  value?: number;
  max?: number;
}

export interface OperationContext<T = unknown> {
  readonly id: number;
  readonly signal: AbortSignal;
  isCurrent: () => boolean;
  setProgress: (value: number, max?: number) => void;
  succeed: (data?: T) => void;
  fail: (error: unknown) => void;
  cancel: () => void;
}

export interface LoadingController<T = unknown> {
  getSnapshot: () => LoadingSnapshot<T>;
  subscribe: (listener: (snapshot: LoadingSnapshot<T>) => void) => () => void;
  start: (options?: StartOperationOptions) => OperationContext<T>;
  run: <R = T>(
    task: (ctx: OperationContext<R>) => Promise<R>,
    options?: StartOperationOptions
  ) => Promise<R | undefined>;
  reset: () => void;
  dispose: () => void;
}
