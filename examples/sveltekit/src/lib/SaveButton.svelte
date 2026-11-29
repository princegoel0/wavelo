<script>
  import { createLoadingStore } from '@wavelo/async/svelte';
  import WaveloLoader from '@wavelo/svelte/WaveloLoader.svelte';

  // The Svelte binding is a store rather than a hook, and that is the whole integration: the
  // page reads `$saving`, `data-wavelo-state` stays an attribute, and the anti-flicker window
  // lives in the options instead of in a timer this file has to keep track of.
  const saving = createLoadingStore({ showDelay: 150, minVisible: 300, slowThreshold: 1200 });
  let saved = $state(0);
  let hold;

  // Five statuses, four design states: a save that was cancelled is not an error a reader
  // caused, so it returns to idle.
  const designState = (status) =>
    status === 'pending' ? 'loading' : status === 'success' ? 'success' : status === 'error' ? 'error' : 'idle';

  const state = $derived(designState($saving.status));
  const showDesign = $derived($saving.visible || $saving.status === 'success');

  const save = () => {
    clearTimeout(hold);
    // start() supersedes the save already in flight, and only the newest operation is still
    // current when its work lands — so a slow first write cannot settle a design the second
    // click owns. Disposal below makes a late resolve inert rather than an error.
    const operation = saving.start();
    void (async () => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
      if (!operation.isCurrent()) return;
      operation.succeed();
      saved += 1;
      hold = setTimeout(() => saving.reset(), 1600);
    })();
  };

  // The store outlives the markup if this file does not release it: unsubscribe happens with
  // `$saving`, but the controller and its pending reset are the component's to dispose.
  $effect(() => () => {
    clearTimeout(hold);
    saving.dispose();
  });
</script>

<form
  class="save-row"
  onsubmit={(event) => {
    event.preventDefault();
    save();
  }}
>
  <button type="submit" disabled={$saving.pending} aria-busy={$saving.pending}>
    {state === 'success' ? 'Saved' : state === 'loading' ? 'Saving' : 'Save draft'}
  </button>
  <WaveloLoader type="button-confirm" size={20} data-wavelo-state={state} loading={showDesign} />
  <span>{saved} saved</span>
</form>
