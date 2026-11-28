<script setup lang="ts">
import { Loader, provideWaveloDefaults } from '@wavelo/vue';
import SaveButton from '../components/SaveButton.vue';

// House style for this subtree: colour, size and the reduced-motion policy are set once
// here, and every loader below — including the ones inside components — inherits them.
provideWaveloDefaults({ color: '#6366f1', size: 24, reducedMotion: 'auto' });

const posts = [
  { id: 1, author: 'Maya Chen', initials: 'MC', time: '2h', text: 'A loader that never moved the text.', media: 'Stable from first paint', likes: 24, replies: 4 },
  { id: 2, author: 'Noah Williams', initials: 'NW', time: '4h', text: 'Reduced motion without a second stylesheet.', media: 'One policy, every framework', likes: 18, replies: 2 },
  { id: 3, author: 'Avery Singh', initials: 'AS', time: '6h', text: 'Skeletons should promise the layout they keep.', media: 'Five matching regions', likes: 31, replies: 6 }
];

// useAsyncData runs on the server and in the browser. The skeleton is therefore what a
// first paint looks like, and count represents the three complete posts that replace it.
const { data, pending } = await useAsyncData('stories', () =>
  new Promise((resolve) => setTimeout(() => resolve(posts), 1200))
);
</script>

<template>
  <main class="page">
    <h1>Wavelo in Nuxt</h1>

    <Loader v-if="pending" type="skeleton-feed" :count="3" label="Loading stories" class-name="feed" />
    <ul v-else class="feed">
      <li v-for="post in data ?? []" :key="post.id" class="feed__post">
        <span class="feed__avatar" aria-hidden="true">{{ post.initials }}</span>
        <div class="feed__header">
          <strong>{{ post.author }}</strong>
          <span>{{ post.time }}</span>
        </div>
        <p class="feed__text">{{ post.text }}</p>
        <div class="feed__media" role="img" :aria-label="post.media">{{ post.media }}</div>
        <div class="feed__actions">
          <button type="button" :aria-label="`${post.likes} likes`">{{ post.likes }} likes</button>
          <button type="button" :aria-label="`${post.replies} replies`">{{ post.replies }} replies</button>
        </div>
      </li>
    </ul>

    <SaveButton />

    <p>
      Publishing
      <Loader type="three-dots" inline size="1em" decorative :loading="pending" />
    </p>
  </main>
</template>
