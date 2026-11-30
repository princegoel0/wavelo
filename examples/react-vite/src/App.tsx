import { FeedSkeleton } from './FeedSkeleton';
import { InlineLoader } from './InlineLoader';
import { RouteBar } from './RouteBar';
import { SaveButton } from './SaveButton';
import { WorkerProgress } from './WorkerProgress';

export function App() {
  return (
    <main className="page">
      <RouteBar />
      <h1>Wavelo in a React SPA</h1>
      <p>
        Four interface patterns, each in the place it normally lives: a button that shows its work
        without resizing, a bar for navigation, a skeleton that holds the shape of the
        content, and a loader sitting on the text line. The worker example below shows
        progress and acknowledged cancellation for a background calculation.
      </p>
      <section>
        <SaveButton />
        <InlineLoader />
      </section>
      <WorkerProgress />
      <FeedSkeleton />
    </main>
  );
}
