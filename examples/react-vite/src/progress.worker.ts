import type { WorkerProgressEnvelope } from '@wavelo/async/innovation-progress';
import type { WorkerProgressCommand } from './worker-progress-protocol';

let activeOperationId: number | null = null;
let sequence = 0;
let completedUnits = 0;
let cancelRequested = false;
let checksum = 0;

function isWorkerCommand(value: unknown): value is WorkerProgressCommand {
  if (typeof value !== 'object' || value === null || !('command' in value) || !('operationId' in value)) {
    return false;
  }

  return (
    (value.command === 'start' || value.command === 'cancel') &&
    typeof value.operationId === 'number' &&
    Number.isInteger(value.operationId) &&
    value.operationId > 0
  );
}

function postEnvelope(envelope: WorkerProgressEnvelope) {
  self.postMessage(envelope);
}

function reportProgress(operationId: number, value: number) {
  postEnvelope({
    v: 1,
    operationId,
    seq: ++sequence,
    type: 'progress',
    value,
    max: 100
  });
}

function reportTerminal(operationId: number, type: 'complete' | 'error' | 'cancel') {
  postEnvelope({ v: 1, operationId, seq: ++sequence, type });
}

function runChunk(operationId: number) {
  if (activeOperationId !== operationId) return;

  if (cancelRequested) {
    reportTerminal(operationId, 'cancel');
    activeOperationId = null;
    return;
  }

  const end = Math.min(completedUnits + 10, 100);
  while (completedUnits < end) {
    for (let iteration = 0; iteration < 5_000; iteration++) {
      checksum = Math.imul(checksum ^ (completedUnits + iteration), 16_777_619) >>> 0;
    }
    completedUnits++;
  }

  reportProgress(operationId, completedUnits);
  if (completedUnits === 100) {
    reportTerminal(operationId, 'complete');
    activeOperationId = null;
    return;
  }

  setTimeout(() => runChunk(operationId), 75);
}

self.addEventListener('message', (event: MessageEvent<unknown>) => {
  if (event.origin !== self.location.origin) return;
  if (!isWorkerCommand(event.data)) return;

  if (event.data.command === 'cancel') {
    if (event.data.operationId === activeOperationId) cancelRequested = true;
    return;
  }

  activeOperationId = event.data.operationId;
  sequence = 0;
  completedUnits = 0;
  cancelRequested = false;
  checksum = 0;
  runChunk(activeOperationId);
});
