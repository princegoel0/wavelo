'use client';

import { useRef, useState } from 'react';
import { useLoadingController } from '@wavelo/async/react';
import { loaderFor } from '@wavelo/react';

// One design for the whole lifecycle, read from the controller's snapshot: idle shows
// nothing, pending runs, success and error morph into their own shape, and the call below
// decides when the design is handed back to idle.
const Feedback = loaderFor('button-confirm', { size: 20 });

// The controller reports five statuses and the design has four states: a save the router
// cancelled is not an error a reader should be shown, so it returns to idle.
const designState = (status: string) =>
  status === 'pending' ? 'loading' : status === 'success' ? 'success' : status === 'error' ? 'error' : 'idle';

const label = (state: string) =>
  state === 'success' ? 'Saved' : state === 'error' ? 'Try again' : state === 'loading' ? 'Saving' : 'Save draft';

export function SaveButton() {
  const [saved, setSaved] = useState(0);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The controller owns the request. Starting one supersedes whatever is in flight, and the
  // three timing options are the presentation: a draft that lands inside 150ms never paints
  // a spinner, and one that does paint stays painted for at least 300ms instead of blinking.
  const { snapshot, start, reset } = useLoadingController({
    showDelay: 150,
    minVisible: 300,
    slowThreshold: 1200
  });
  const state = designState(snapshot.status);

  const save = () => {
    if (hold.current) clearTimeout(hold.current);
    const operation = start();
    void (async () => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
      // Latest request wins: a save superseded while it was in flight never commits its own
      // result, so the second click's outcome is the one on screen.
      if (!operation.isCurrent()) return;
      operation.succeed();
      setSaved((count) => count + 1);
      hold.current = setTimeout(() => reset(), 1600);
    })();
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}
    >
      <button type="submit" disabled={snapshot.pending} aria-busy={snapshot.pending}>
        {label(state)}
      </button>
      {/* `visible`, not `pending`, decides whether the design is on screen: that is the
          anti-flicker window. It then holds through the success morph until reset() — the
          controller times presentation, not the design's own celebration. */}
      <Feedback data-wavelo-state={state} loading={snapshot.visible || state === 'success'} />
      <span>{saved} saved</span>
    </form>
  );
}
