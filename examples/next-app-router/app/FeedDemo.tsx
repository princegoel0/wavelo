'use client';

import { useEffect, useState } from 'react';

const posts = [
  { id: 1, author: 'Maya Chen', initials: 'MC', time: '2h', text: 'A loader that never moved the text.', media: 'Stable from first paint', likes: 24, replies: 4 },
  { id: 2, author: 'Noah Williams', initials: 'NW', time: '4h', text: 'Reduced motion without a second stylesheet.', media: 'One policy, every framework', likes: 18, replies: 2 },
  { id: 3, author: 'Avery Singh', initials: 'AS', time: '6h', text: 'Skeletons should promise the layout they keep.', media: 'Five matching regions', likes: 31, replies: 6 }
];

// The server supplies literal, validated skeleton markup for the first paint. Without
// JavaScript that skeleton remains useful; hydration replaces it with three matching posts.
export function FeedDemo({ initialHtml }: { initialHtml: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 2000);
    return () => window.clearTimeout(timer);
  }, []);

  // biome-ignore lint/security/noDangerouslySetInnerHtml: initialHtml is trusted markup from Wavelo's validated core renderer.
  if (!ready) return <div dangerouslySetInnerHTML={{ __html: initialHtml }} />;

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
