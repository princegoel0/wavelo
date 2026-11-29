import type { TimerScheduler } from './types.js';

export interface FakeClock extends TimerScheduler {
  advance: (ms: number) => void;
  pendingCount: () => number;
  assertClean: () => void;
}

/**
 * Deterministic fake-clock driver for testing loading states without real sleeps (F31).
 */
export function createFakeClock(): FakeClock {
  let nowMs = 0;
  let nextId = 1;
  const timers = new Map<number, { fn: () => void; at: number }>();

  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, at: nowMs + Math.max(0, ms) });
      return id as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimeout(id) {
      timers.delete(id as unknown as number);
    },
    now: () => nowMs,
    advance(ms) {
      const target = nowMs + Math.max(0, ms);
      while (true) {
        let earliestId: number | null = null;
        let earliestAt = Infinity;
        for (const [id, entry] of timers.entries()) {
          if (entry.at <= target && entry.at < earliestAt) {
            earliestAt = entry.at;
            earliestId = id;
          }
        }
        if (earliestId === null) break;
        const entry = timers.get(earliestId)!;
        timers.delete(earliestId);
        nowMs = entry.at;
        entry.fn();
      }
      nowMs = target;
    },
    pendingCount: () => timers.size,
    assertClean() {
      if (timers.size > 0) {
        throw new Error(`Expected 0 pending timers, found ${timers.size}.`);
      }
    }
  };
}
