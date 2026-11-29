import { Component, OnDestroy, computed, signal } from '@angular/core';
import { createAngularLoadingController } from '@wavelo/async/angular';
import { LoaderComponent } from '@wavelo/angular';

type State = 'idle' | 'loading' | 'success' | 'error';

const labels: Record<State, string> = {
  idle: 'Save draft',
  loading: 'Saving',
  success: 'Saved',
  error: 'Try again'
};

// One design for the whole lifecycle. `data-wavelo-state` is read from the host element
// when the loader renders, so the label is bound as well: it names the state for
// assistive technology, and it is the input change that makes an OnPush component
// re-render and pick the new attribute up.
@Component({
  selector: 'app-save-button',
  standalone: true,
  imports: [LoaderComponent],
  template: `
    <button type="button" (click)="save()" [disabled]="pending()" [attr.aria-busy]="pending()">
      {{ labels[state()] }}
    </button>
    <wavelo-loader
      type="button-confirm"
      [size]="20"
      [attr.data-wavelo-state]="state()"
      [label]="labels[state()]"
      [loading]="showDesign()"
    />
    <span>{{ saved() }} saved</span>
  `
})
export class SaveButtonComponent implements OnDestroy {
  readonly labels = labels;
  // The async binding is Observable-shaped rather than Signal-based, so a component on any
  // supported Angular version subscribes once and keeps the snapshot in a signal of its own.
  // The three timing options belong to the controller: a write that lands inside 150ms never
  // paints a spinner, one that paints stays painted for 300ms, and `slowThreshold` is the
  // point at which a long save could be given its own copy.
  readonly saving = createAngularLoadingController({ showDelay: 150, minVisible: 300, slowThreshold: 1200 });
  readonly snapshot = signal(this.saving.getSnapshot());
  readonly saved = signal(0);

  // Five statuses, four design states: a save that was cancelled is not an error a reader
  // caused, so it returns to idle.
  readonly state = computed<State>(() => {
    const status = this.snapshot().status;
    return status === 'pending' ? 'loading' : status === 'success' ? 'success' : status === 'error' ? 'error' : 'idle';
  });
  readonly pending = computed(() => this.snapshot().pending);
  // `visible`, not `pending`, is the window the anti-flicker options decided; the success term
  // holds the morph on screen until reset() hands the button back to idle.
  readonly showDesign = computed(() => this.snapshot().visible || this.state() === 'success');

  private readonly subscription = this.saving.subscribe((next) => this.snapshot.set(next));
  private hold: ReturnType<typeof setTimeout> | undefined;

  save(): void {
    clearTimeout(this.hold);
    // start() supersedes whatever save is already in flight, and only the newest operation is
    // still current when its work resolves: a stale write cannot settle a button the next
    // click owns. ngOnDestroy's destroy() makes a resolve after teardown inert as well.
    const operation = this.saving.start();
    void (async () => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
      if (!operation.isCurrent()) return;
      operation.succeed();
      this.saved.update((count) => count + 1);
      this.hold = setTimeout(() => this.saving.reset(), 1600);
    })();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
    this.saving.destroy();
  }
}
