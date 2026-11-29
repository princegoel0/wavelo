<script setup lang="ts">
import { computed, ref } from 'vue';
import { useLoadingController } from '@wavelo/async/vue';
import { loaderFor } from '@wavelo/vue';

// One design for the whole lifecycle, exactly as the button-confirm sheet expects it.
const Feedback = loaderFor('button-confirm', { size: 20 });
const saved = ref(0);

// The controller owns this request. Its snapshot arrives as a shallow ref, so the component
// derives everything else: `showDelay` keeps a write that lands inside 150ms from painting a
// spinner at all, `minVisible` keeps one that paints from blinking out, and disposal at scope
// end makes a timer that fires after this component is gone inert rather than an error.
const saving = useLoadingController({ showDelay: 150, minVisible: 300, slowThreshold: 1200 });
const pending = computed(() => saving.snapshot.value.pending);

// Five statuses, four design states: a save that was cancelled is not an error a reader
// caused, so it returns to idle.
const state = computed(() => {
  const status = saving.snapshot.value.status;
  return status === 'pending' ? 'loading' : status === 'success' ? 'success' : status === 'error' ? 'error' : 'idle';
});
const showDesign = computed(() => saving.snapshot.value.visible || state.value === 'success');

let hold: ReturnType<typeof setTimeout> | undefined;

const save = () => {
  clearTimeout(hold);
  // start() supersedes whatever save is in flight, and only the newest context is still
  // current when its work resolves — so a slow first write cannot settle the design that the
  // second click already owns.
  const operation = saving.start();
  void (async () => {
    await new Promise((resolve) => setTimeout(resolve, 1400));
    if (!operation.isCurrent()) return;
    operation.succeed();
    saved.value += 1;
    hold = setTimeout(() => saving.reset(), 1600);
  })();
};
</script>

<template>
  <form @submit.prevent="save" class="save-row">
    <button type="submit" :disabled="pending" :aria-busy="pending">
      {{ state === 'success' ? 'Saved' : state === 'loading' ? 'Saving' : 'Save draft' }}
    </button>
    <!-- One design for the whole lifecycle. `visible`, not `pending`, is the window the
         anti-flicker options decided; the success term holds it on screen long enough to
         finish its morph, and reset() is what hands the button back to idle. -->
    <component :is="Feedback" v-bind="{ 'data-wavelo-state': state, loading: showDesign }" />
    <span>{{ saved }} saved</span>
  </form>
</template>
