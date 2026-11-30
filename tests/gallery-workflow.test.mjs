import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveGalleryDeployment } from '../scripts/gallery-deployment.mjs';

const sha = 'a'.repeat(40);

test('validation-only release skips Gallery when registry postflight did not run', () => {
  assert.deepEqual(resolveGalleryDeployment({
    eventName: 'workflow_run',
    releaseConclusion: 'success',
    releaseSha: sha,
    jobs: [
      { name: 'Validate release', conclusion: 'success' },
      { name: 'Publish npm packages', conclusion: 'skipped' },
      { name: 'Registry postflight', conclusion: 'skipped' }
    ]
  }), { deploy: false });
});

test('published release deploys the exact commit after successful registry postflight', () => {
  assert.deepEqual(resolveGalleryDeployment({
    eventName: 'workflow_run',
    releaseConclusion: 'success',
    releaseSha: sha,
    jobs: [{ name: 'Registry postflight', conclusion: 'success' }]
  }), { deploy: true, sha });
});

test('manual deployment requires and uses its explicit full commit SHA', () => {
  assert.deepEqual(resolveGalleryDeployment({
    eventName: 'workflow_dispatch',
    manualSha: sha
  }), { deploy: true, sha });
});

test('manual deployment rejects a short SHA', () => {
  assert.throws(() => resolveGalleryDeployment({
    eventName: 'workflow_dispatch',
    manualSha: 'abc123'
  }), /full released commit SHA/);
});

test('unknown trigger fails explicitly', () => {
  assert.throws(() => resolveGalleryDeployment({
    eventName: 'push'
  }), /Unsupported gallery trigger: push/);
});
