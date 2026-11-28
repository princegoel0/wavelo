import { renderReactLoader } from '@wavelo/react/server';
import { SaveButton } from '../components/save-button';
import { FeedDemo } from './FeedDemo';

// A Server Component. renderReactLoader returns first-paint markup and the slice it needs,
// so the placeholder costs no component JavaScript. A small client boundary replaces it
// with posts; the SaveButton below is a client component from the package boundary.
export default function Page() {
  const shell = renderReactLoader({ type: 'skeleton-feed', count: 3, label: 'Loading stories', className: 'feed' });

  return (
    <main style={{ maxWidth: '44rem', margin: '0 auto', padding: '3rem 1.25rem' }}>
      <h1>Wavelo in the App Router</h1>
      <p>
        The placeholder below is markup from the server, styled by the sheet the root layout
        imported. Nothing about it ships a component.
      </p>
      {/* core's own markup, from a literal configuration: every value is escaped or
          rejected by validation before it becomes a string, and nothing here comes from a
          request. The client boundary swaps it for posts with the same five regions. */}
      <FeedDemo initialHtml={shell.html} />
      <hr />
      <SaveButton />
    </main>
  );
}
