import { Component } from '@angular/core';
import { LoaderComponent, WAVELO_DEFAULTS } from '@wavelo/angular';
import { SaveButtonComponent } from './save-button.component';

// WAVELO_DEFAULTS is per injector, never a module global, so a server render cannot leak
// one request's house style into another.
@Component({
  selector: 'app-root',
  standalone: true,
  imports: [LoaderComponent, SaveButtonComponent],
  providers: [{ provide: WAVELO_DEFAULTS, useValue: { color: '#6366f1', size: 24, reducedMotion: 'auto' } }],
  template: `
    <main class="page">
      <h1>Wavelo in a standalone Angular app</h1>

      @if (loading) {
        <!-- The placeholder has three complete posts, each with the same five regions
             as the list that replaces it. -->
        <wavelo-loader type="skeleton-feed" [count]="3" label="Loading stories" className="feed" />
      } @else {
        <ul class="feed">
          @for (post of posts; track post.id) {
            <li class="feed__post">
              <span class="feed__avatar" aria-hidden="true">{{ post.initials }}</span>
              <div class="feed__header">
                <strong>{{ post.author }}</strong>
                <span>{{ post.time }}</span>
              </div>
              <p class="feed__text">{{ post.text }}</p>
              <div class="feed__media" role="img" [attr.aria-label]="post.media">{{ post.media }}</div>
              <div class="feed__actions">
                <button type="button" [attr.aria-label]="post.likes + ' likes'">{{ post.likes }} likes</button>
                <button type="button" [attr.aria-label]="post.replies + ' replies'">{{ post.replies }} replies</button>
              </div>
            </li>
          }
        </ul>
      }

      <app-save-button />

      <p>
        Syncing
        <!-- inline puts the box on the text line; with a sentence already saying it, the
             loader is decorative and carries no label. -->
        <wavelo-loader type="three-dots" [inline]="true" [decorative]="true" [loading]="loading" size="1em" />
      </p>
    </main>
  `
})
export class AppComponent {
  loading = true;
  posts = [
    { id: 1, author: 'Maya Chen', initials: 'MC', time: '2h', text: 'A loader that never moved the text.', media: 'Stable from first paint', likes: 24, replies: 4 },
    { id: 2, author: 'Noah Williams', initials: 'NW', time: '4h', text: 'Reduced motion without a second stylesheet.', media: 'One policy, every framework', likes: 18, replies: 2 },
    { id: 3, author: 'Avery Singh', initials: 'AS', time: '6h', text: 'Skeletons should promise the layout they keep.', media: 'Five matching regions', likes: 31, replies: 6 }
  ];

  constructor() {
    setTimeout(() => (this.loading = false), 1800);
  }
}
