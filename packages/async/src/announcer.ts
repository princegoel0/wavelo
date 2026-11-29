import type { LoadingSnapshot } from './types.js';

export type AnnouncementKind = 'loading' | 'slow' | 'progress' | 'success' | 'error' | 'cancelled';

export interface AnnouncementEvent {
  kind: AnnouncementKind;
  operationId: number;
  percent?: number;
  message: string;
}

export interface AnnouncementMessages {
  loading?: string;
  slow?: string;
  success?: string;
  error?: string;
  cancelled?: string;
  progress?: (percent: number) => string;
}

export interface AnnouncementPolicyOptions {
  milestones?: number[];
  throttleMs?: number;
  messages?: AnnouncementMessages;
  format?: (event: Omit<AnnouncementEvent, 'message'>) => string;
  now?: () => number;
}

export interface AnnouncementPolicy {
  evaluate: (snapshot: LoadingSnapshot) => AnnouncementEvent | null;
  reset: () => void;
}

const defaultMessages: Required<AnnouncementMessages> = {
  loading: 'Loading',
  slow: 'Still loading',
  success: 'Completed',
  error: 'Loading failed',
  cancelled: 'Cancelled',
  progress: (percent) => `${percent}%`
};

/**
 * Restrained status announcement policy (F06).
 * Coalesces repeated updates, announces configured progress milestones, and ensures
 * terminal messages occur once per operation.
 */
export function createAnnouncementPolicy(options: AnnouncementPolicyOptions = {}): AnnouncementPolicy {
  const milestones = [...(options.milestones ?? [25, 50, 75, 100])].sort((a, b) => a - b);
  const throttleMs = options.throttleMs ?? 1000;
  const now = options.now ?? (() => Date.now());
  const msgs = { ...defaultMessages, ...options.messages };

  let lastOperationId = -1;
  let announcedLoading = false;
  let announcedSlow = false;
  let announcedTerminal = false;
  let lastMilestone = -1;
  let lastAnnouncementAt = -Infinity;

  const formatMessage = (kind: AnnouncementKind, percent?: number): string => {
    if (options.format) {
      return options.format({ kind, operationId: lastOperationId, percent });
    }
    if (kind === 'progress') return msgs.progress(percent ?? 0);
    return msgs[kind];
  };

  const resetForOperation = (operationId: number) => {
    lastOperationId = operationId;
    announcedLoading = false;
    announcedSlow = false;
    announcedTerminal = false;
    lastMilestone = -1;
  };

  return {
    evaluate(snapshot: LoadingSnapshot): AnnouncementEvent | null {
      if (snapshot.disposed) return null;
      if (snapshot.operationId !== lastOperationId) {
        resetForOperation(snapshot.operationId);
      }

      if (snapshot.status === 'success' || snapshot.status === 'error' || snapshot.status === 'cancelled') {
        if (announcedTerminal) return null;
        announcedTerminal = true;
        lastAnnouncementAt = now();
        return {
          kind: snapshot.status,
          operationId: snapshot.operationId,
          message: formatMessage(snapshot.status)
        };
      }

      if (!snapshot.pending) return null;

      if (snapshot.isSlow && !announcedSlow) {
        announcedSlow = true;
        lastAnnouncementAt = now();
        return {
          kind: 'slow',
          operationId: snapshot.operationId,
          message: formatMessage('slow')
        };
      }

      if (!snapshot.progress.indeterminate && snapshot.progress.percent !== undefined) {
        const pct = snapshot.progress.percent;
        const reached = milestones.filter((m) => pct >= m && m > lastMilestone).pop();
        if (reached !== undefined) {
          const t = now();
          if (t - lastAnnouncementAt >= throttleMs || reached === 100) {
            lastMilestone = reached;
            lastAnnouncementAt = t;
            return {
              kind: 'progress',
              operationId: snapshot.operationId,
              percent: pct,
              message: formatMessage('progress', pct)
            };
          }
        }
      }

      if (snapshot.visible && !announcedLoading) {
        announcedLoading = true;
        lastAnnouncementAt = now();
        return {
          kind: 'loading',
          operationId: snapshot.operationId,
          message: formatMessage('loading')
        };
      }

      return null;
    },
    reset() {
      resetForOperation(-1);
      lastAnnouncementAt = -Infinity;
    }
  };
}
