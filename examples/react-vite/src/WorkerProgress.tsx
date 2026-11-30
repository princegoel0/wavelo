import { useEffect, useRef, useState } from 'react';
import { useLoadingController } from '@wavelo/async/react';
import { createWorkerProgressBridge } from '@wavelo/async/innovation-progress';
import { loaderFor } from '@wavelo/react';
import type { OperationContext } from '@wavelo/async';
import type { WorkerProgressCommand } from './worker-progress-protocol';

const BackgroundLoader = loaderFor('ring', { size: 16, label: 'Background calculation' });

export function WorkerProgress() {
  const { controller, snapshot } = useLoadingController({ showDelay: 100, minVisible: 250 });
  const workerRef = useRef<Worker | null>(null);
  const bridgeRef = useRef<ReturnType<typeof createWorkerProgressBridge> | null>(null);
  const operationRef = useRef<OperationContext | null>(null);
  const [ready, setReady] = useState(false);
  const [cancelRequested, setCancelRequested] = useState(false);

  useEffect(() => {
    const worker = new Worker(new URL('./progress.worker.ts', import.meta.url), { type: 'module' });
    const bridge = createWorkerProgressBridge(worker, controller, { coalesceMs: 50 });
    const offCancelRequest = bridge.onCancelRequest(({ operationId }) => {
      if (operationId !== null) {
        const command: WorkerProgressCommand = { command: 'cancel', operationId };
        worker.postMessage(command);
      }
    });
    const onWorkerError = (event: ErrorEvent) => {
      const operation = operationRef.current;
      if (operation?.isCurrent()) operation.fail(new Error(event.message || 'Worker failed'));
    };

    worker.addEventListener('error', onWorkerError);
    workerRef.current = worker;
    bridgeRef.current = bridge;
    setReady(true);

    return () => {
      offCancelRequest();
      worker.removeEventListener('error', onWorkerError);
      bridge.dispose();
      worker.terminate();
      workerRef.current = null;
      bridgeRef.current = null;
    };
  }, [controller]);

  useEffect(() => {
    if (!snapshot.pending) setCancelRequested(false);
  }, [snapshot.pending]);

  const start = () => {
    const worker = workerRef.current;
    const bridge = bridgeRef.current;
    if (!ready || !worker || !bridge || snapshot.pending) return;

    const operation = controller.start({ max: 100 });
    operationRef.current = operation;
    bridge.attach(operation);
    worker.postMessage({ command: 'start', operationId: operation.id } satisfies WorkerProgressCommand);
  };

  const cancel = () => {
    const bridge = bridgeRef.current;
    if (!snapshot.pending || !bridge || bridge.cancelRequested) return;
    bridge.requestCancel();
    setCancelRequested(true);
  };

  const progress = snapshot.progress.percent;
  const errorMessage = snapshot.error instanceof Error ? snapshot.error.message : 'Unknown worker error';
  const statusMessage =
    snapshot.status === 'error'
      ? `Background calculation failed: ${errorMessage}`
      : snapshot.status === 'cancelled'
        ? 'Calculation cancelled by the worker'
        : snapshot.status === 'success'
          ? 'Background calculation complete'
          : snapshot.pending
            ? cancelRequested
              ? 'Cancellation requested; waiting for the worker to acknowledge'
              : `Calculating in a worker${progress === undefined ? '' : `: ${Math.round(progress)}% complete`}`
            : 'Ready to start a background calculation';

  return (
    <section className="worker-progress" aria-labelledby="worker-progress-title" aria-busy={snapshot.pending}>
      <h2 id="worker-progress-title">Worker-backed progress</h2>
      <p>
        A module worker performs a chunked calculation and reports versioned progress. Cancellation stays pending
        until the worker acknowledges it.
      </p>
      <progress
        className="worker-progress__bar"
        aria-label="Background calculation progress"
        max={100}
        value={snapshot.progress.value}
      />
      <div className="worker-progress__controls">
        <button type="button" className="button" onClick={start} disabled={!ready || snapshot.pending}>
          <span className="button__slot">
            <BackgroundLoader loading={snapshot.visible} />
          </span>
          {snapshot.pending ? 'Calculating' : snapshot.status === 'success' ? 'Run again' : 'Start calculation'}
        </button>
        <button type="button" className="button" onClick={cancel} disabled={!snapshot.pending || cancelRequested}>
          Cancel
        </button>
      </div>
      <p className="worker-progress__status" role="status">
        {statusMessage}
      </p>
    </section>
  );
}
