export type { WorkerProgressEnvelope } from '@wavelo/async/innovation-progress';

export type WorkerProgressCommand =
  | { command: 'start'; operationId: number }
  | { command: 'cancel'; operationId: number };
