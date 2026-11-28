import { useEffect, useState } from 'react';
import { Loader } from '@wavelo/react';

const posts = [
  { id: 1, author: 'Maya Chen', initials: 'MC', time: '2h', text: 'A loader that never moved the text.', media: 'Stable from first paint', likes: 24, replies: 4 },
  { id: 2, author: 'Noah Williams', initials: 'NW', time: '4h', text: 'Reduced motion without a second stylesheet.', media: 'One policy, every framework', likes: 18, replies: 2 },
  { id: 3, author: 'Avery Singh', initials: 'AS', time: '6h', text: 'Skeletons should promise the layout they keep.', media: 'Five matching regions', likes: 31, replies: 6 }
];

// The skeleton is the shape of the content that will replace it, so nothing jumps when
// the data arrives. `count` is three complete posts; `loading` is the only prop that
// changes when the request finishes.
export function FeedSkeleton() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 2400);
    return () => window.clearTimeout(timer);
  }, []);

  if (ready) {
    return (
      <ul className="feed">
        {posts.map((post) => (
          <li key={post.id} className="feed__post">
            <span className="feed__avatar" aria-hidden="true">{post.initials}</span>
            <div className="feed__header">
              <strong>{post.author}</strong>
              <span>{post.time}</span>
            </div>
            <p className="feed__text">{post.text}</p>
            <div className="feed__media" role="img" aria-label={post.media}>{post.media}</div>
            <div className="feed__actions">
              <button type="button" aria-label={`${post.likes} likes`}>{post.likes} likes</button>
              <button type="button" aria-label={`${post.replies} replies`}>{post.replies} replies</button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  return <Loader type="skeleton-feed" count={3} loading label="Loading posts" className="feed" />;
}
