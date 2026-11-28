<script>
  import WaveloLoader from '@wavelo/svelte/WaveloLoader.svelte';
  import { provideWaveloDefaults } from '@wavelo/svelte';
  import { onMount } from 'svelte';
  import SaveButton from '#lib/SaveButton.svelte';

  // House style for everything under this route. It is context, not a module global, so a
  // server render cannot leak one request's defaults into another.
  provideWaveloDefaults({ color: '#6366f1', size: 24, reducedMotion: 'auto' });

  const posts = [
    { id: 1, author: 'Maya Chen', initials: 'MC', time: '2h', text: 'A loader that never moved the text.', media: 'Stable from first paint', likes: 24, replies: 4 },
    { id: 2, author: 'Noah Williams', initials: 'NW', time: '4h', text: 'Reduced motion without a second stylesheet.', media: 'One policy, every framework', likes: 18, replies: 2 },
    { id: 3, author: 'Avery Singh', initials: 'AS', time: '6h', text: 'Skeletons should promise the layout they keep.', media: 'Five matching regions', likes: 31, replies: 6 }
  ];
  let stories = $state(null);
  // The loader's own visibility is the only state this page tracks. Its count is three
  // complete posts, each with the same five regions as the content below.
  const pending = $derived(stories === null);

  onMount(() => {
    const timer = setTimeout(() => {
      stories = posts;
    }, 1400);
    return () => clearTimeout(timer);
  });
</script>

<main class="page">
  <h1>Wavelo in SvelteKit</h1>

  {#if pending}
    <WaveloLoader type="skeleton-feed" count={3} label="Loading stories" className="feed" />
  {:else}
    <ul class="feed">
      {#each stories as post (post.id)}
        <li class="feed__post">
          <span class="feed__avatar" aria-hidden="true">{post.initials}</span>
          <div class="feed__header">
            <strong>{post.author}</strong>
            <span>{post.time}</span>
          </div>
          <p class="feed__text">{post.text}</p>
          <div class="feed__media" role="img" aria-label={post.media}>{post.media}</div>
          <div class="feed__actions">
            <button type="button" aria-label={`${post.likes} likes`}>{post.likes} likes</button>
            <button type="button" aria-label={`${post.replies} replies`}>{post.replies} replies</button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  <SaveButton />

  <p>
    Syncing
    <WaveloLoader type="three-dots" inline size="1em" decorative loading={pending} />
  </p>
</main>
