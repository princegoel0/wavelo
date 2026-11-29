import { useTaskGroup } from '@wavelo/async/react';
import { loaderFor } from '@wavelo/react';

// One design, bound with the options it always uses: size for the button's text line,
// and the accessible name a spinner alone never has.
const Spinner = loaderFor('ring', { size: 16, label: 'Saving' });

export function SaveButton() {
  // A save is two requests, not one boolean: the group folds validate and persist into the
  // single `busy` this button reads, and because persist is weighted twice, `partialPercent`
  // is the honest share of the work done when validation lands and the write is halfway out.
  const { snapshot, group } = useTaskGroup();
  const busy = snapshot.busy;
  const detail = busy && snapshot.partialPercent !== undefined
    ? `${snapshot.partialPercent}% of the save complete`
    : undefined;

  const save = async () => {
    group.start('validate', { total: 1 });
    await new Promise((resolve) => setTimeout(resolve, 600));
    group.complete('validate');

    group.start('persist', { weight: 2, total: 1 });
    await new Promise((resolve) => setTimeout(resolve, 800));
    group.complete('persist');
  };

  return (
    <button
      type="button"
      className="button"
      onClick={save}
      disabled={busy}
      aria-busy={busy}
      title={detail}
    >
      {/* `loading={false}` renders nothing at all — no element, no slice — so the slot
          collapses when idle and the label needs no second element to shift back. */}
      <span className="button__slot">
        <Spinner loading={busy} />
      </span>
      {busy ? 'Saving' : 'Save'}
    </button>
  );
}
