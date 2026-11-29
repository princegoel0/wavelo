export type AiStreamPhase = 'idle' | 'waiting' | 'tool_call' | 'streaming' | 'completed' | 'error' | 'stopped';

export interface AiStreamSnapshot {
  phase: AiStreamPhase;
  recommendedDesign: string;
  elapsedMs: number;
  toolName?: string;
  error?: unknown;
}

const PHASE_DESIGN_MAP: Record<AiStreamPhase, string> = {
  idle: 'thinking-glow',
  waiting: 'thinking-glow',
  tool_call: 'ai-tool-handoff',
  streaming: 'token-stream',
  completed: 'success-ring',
  error: 'error-shake',
  stopped: 'stream-cursor'
};

/**
 * Provider-neutral AI/streaming phase presenter (F16).
 * Maps explicit phase events onto existing Wavelo designs without fabricating token
 * percentages or logging/announcing prompt/token contents.
 */
export function createAiStreamPresenter(options: { now?: () => number } = {}) {
  const now = options.now ?? (() => Date.now());
  const listeners = new Set<(snap: AiStreamSnapshot) => void>();
  let startedAt: number | null = null;
  let snapshot: AiStreamSnapshot = {
    phase: 'idle',
    recommendedDesign: PHASE_DESIGN_MAP.idle,
    elapsedMs: 0
  };

  const emit = (next: AiStreamSnapshot) => {
    snapshot = next;
    for (const l of [...listeners]) l(snapshot);
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: (snap: AiStreamSnapshot) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    transition(phase: AiStreamPhase, meta: { toolName?: string; error?: unknown } = {}) {
      if (phase === 'waiting' && startedAt === null) startedAt = now();
      const elapsedMs = startedAt !== null ? Math.max(0, now() - startedAt) : 0;
      if (phase === 'idle') startedAt = null;
      emit({
        phase,
        recommendedDesign: PHASE_DESIGN_MAP[phase],
        elapsedMs,
        toolName: phase === 'tool_call' ? meta.toolName : undefined,
        error: phase === 'error' ? meta.error : undefined
      });
    },
    reset() {
      startedAt = null;
      emit({ phase: 'idle', recommendedDesign: PHASE_DESIGN_MAP.idle, elapsedMs: 0 });
    }
  };
}
