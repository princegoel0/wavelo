import type { OperationContext } from './types.js';

export interface TransferProgressEvent {
  loaded: number;
  total: number | undefined;
  percent: number | undefined;
  indeterminate: boolean;
  bytesPerSecond?: number;
  etaSeconds?: number;
}

export function formatTransferRate(
  bytesLoaded: number,
  elapsedMs: number,
  totalBytes?: number
): { bytesPerSecond: number; etaSeconds: number | undefined } {
  if (elapsedMs <= 0 || !Number.isFinite(bytesLoaded) || bytesLoaded < 0) {
    return { bytesPerSecond: 0, etaSeconds: undefined };
  }
  const bytesPerSecond = (bytesLoaded / elapsedMs) * 1000;
  if (
    totalBytes === undefined ||
    !Number.isFinite(totalBytes) ||
    totalBytes <= bytesLoaded ||
    bytesPerSecond <= 0
  ) {
    return { bytesPerSecond, etaSeconds: undefined };
  }
  return {
    bytesPerSecond,
    etaSeconds: Math.ceil((totalBytes - bytesLoaded) / bytesPerSecond)
  };
}

/**
 * Observes a caller-owned Response stream without unbounded buffering (F15).
 * Leaves total indeterminate when Content-Length is missing or invalid.
 */
export function observeResponseStream(
  response: Response,
  onProgress: (event: TransferProgressEvent) => void,
  options: { now?: () => number; controller?: OperationContext } = {}
): Response {
  const rawLen = response.headers.get('content-length');
  const parsedLen = rawLen !== null && /^\d+$/.test(rawLen.trim()) ? Number(rawLen.trim()) : NaN;
  const total = Number.isFinite(parsedLen) && parsedLen > 0 ? parsedLen : undefined;

  if (!response.body) return response;

  const now = options.now ?? (() => Date.now());
  const startMs = now();
  let loaded = 0;

  const reader = response.body.getReader();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        controller.close();
        return;
      }
      loaded += value.byteLength;
      const percent = total !== undefined ? Math.min(100, Math.round((loaded / total) * 100)) : undefined;
      const { bytesPerSecond, etaSeconds } = formatTransferRate(loaded, now() - startMs, total);
      options.controller?.setProgress(loaded, total);
      onProgress({
        loaded,
        total,
        percent,
        indeterminate: total === undefined,
        bytesPerSecond,
        etaSeconds
      });
      controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    }
  });

  return new Response(stream, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers
  });
}

export interface XhrLike {
  addEventListener: (type: string, listener: (event: unknown) => void) => void;
  removeEventListener: (type: string, listener: (event: unknown) => void) => void;
}

export function observeXhrProgress(
  xhr: XhrLike,
  onProgress: (event: TransferProgressEvent) => void
): () => void {
  const handleProgress = (raw: unknown) => {
    const evt = raw as { lengthComputable?: boolean; loaded?: number; total?: number };
    const loaded = typeof evt.loaded === 'number' && Number.isFinite(evt.loaded) ? evt.loaded : 0;
    const total =
      evt.lengthComputable && typeof evt.total === 'number' && Number.isFinite(evt.total) && evt.total > 0
        ? evt.total
        : undefined;
    onProgress({
      loaded,
      total,
      percent: total !== undefined ? Math.min(100, Math.round((loaded / total) * 100)) : undefined,
      indeterminate: total === undefined
    });
  };
  xhr.addEventListener('progress', handleProgress);
  return () => xhr.removeEventListener('progress', handleProgress);
}

export type BatchItemStatus = 'pending' | 'active' | 'paused' | 'error' | 'completed';

export interface BatchTransferItem {
  id: string;
  name: string;
  size?: number;
  loaded: number;
  status: BatchItemStatus;
  error?: unknown;
}

export interface BatchTransferSnapshot {
  items: readonly BatchTransferItem[];
  totalBytes: number | undefined;
  loadedBytes: number;
  percent: number | undefined;
  indeterminate: boolean;
  activeCount: number;
  completedCount: number;
  errorCount: number;
}

/**
 * Batch transfer state model (F26).
 * Tracks per-item rows and overall summary; caller owns transport retry/cancel.
 */
export function createBatchTransfer(initialItems: readonly Omit<BatchTransferItem, 'loaded' | 'status'>[] = []) {
  const items = new Map<string, BatchTransferItem>();
  for (const item of initialItems) {
    items.set(item.id, { ...item, loaded: 0, status: 'pending' });
  }
  const listeners = new Set<(snap: BatchTransferSnapshot) => void>();

  const compute = (): BatchTransferSnapshot => {
    const list = [...items.values()].map((i) => ({ ...i }));
    let totalBytes = 0;
    let loadedBytes = 0;
    let hasUnknown = list.length === 0;
    let activeCount = 0;
    let completedCount = 0;
    let errorCount = 0;

    for (const item of list) {
      loadedBytes += item.loaded;
      if (item.size !== undefined && item.size > 0) totalBytes += item.size;
      else hasUnknown = true;
      if (item.status === 'active') activeCount++;
      else if (item.status === 'completed') completedCount++;
      else if (item.status === 'error') errorCount++;
    }
    const indeterminate = hasUnknown || totalBytes <= 0;
    return {
      items: list,
      totalBytes: indeterminate ? undefined : totalBytes,
      loadedBytes,
      indeterminate,
      percent: indeterminate ? undefined : Math.min(100, Math.round((loadedBytes / totalBytes) * 100)),
      activeCount,
      completedCount,
      errorCount
    };
  };

  let snapshot = compute();
  const emit = () => {
    snapshot = compute();
    for (const l of [...listeners]) l(snapshot);
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: (snap: BatchTransferSnapshot) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    add(item: Omit<BatchTransferItem, 'loaded' | 'status'>) {
      items.set(item.id, { ...item, loaded: 0, status: 'pending' });
      emit();
    },
    setStatus(id: string, status: BatchItemStatus, error?: unknown) {
      const item = items.get(id);
      if (!item) return;
      item.status = status;
      item.error = status === 'error' ? error : undefined;
      if (status === 'completed' && item.size !== undefined) item.loaded = item.size;
      emit();
    },
    updateProgress(id: string, loaded: number, size?: number) {
      const item = items.get(id);
      if (!item) return;
      if (size !== undefined && size > 0) item.size = size;
      if (Number.isFinite(loaded) && loaded >= 0) item.loaded = loaded;
      if (item.status === 'pending') item.status = 'active';
      emit();
    },
    remove(id: string) {
      if (items.delete(id)) emit();
    }
  };
}
