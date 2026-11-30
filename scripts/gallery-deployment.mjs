import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const fullSha = /^[0-9a-f]{40}$/;

function requireFullSha(value, description) {
  if (!fullSha.test(value ?? '')) {
    throw new Error(`A full ${description} SHA is required`);
  }
  return value;
}

export function resolveGalleryDeployment({
  eventName,
  releaseConclusion,
  manualSha,
  releaseSha,
  jobs = []
}) {
  if (eventName === 'workflow_dispatch') {
    return { deploy: true, sha: requireFullSha(manualSha, 'released commit') };
  }

  if (eventName !== 'workflow_run') {
    throw new Error(`Unsupported gallery trigger: ${eventName}`);
  }

  if (releaseConclusion !== 'success') return { deploy: false };
  if (!Array.isArray(jobs)) throw new TypeError('Release jobs must be an array');
  const postflightPassed = jobs.some((job) =>
    job.name === 'Registry postflight' && job.conclusion === 'success'
  );
  if (!postflightPassed) return { deploy: false };

  return { deploy: true, sha: requireFullSha(releaseSha, 'released commit') };
}

function readReleaseJobs() {
  const runId = process.env.RELEASE_RUN_ID;
  if (!/^\d+$/.test(runId ?? '')) throw new Error('Release run ID is missing');

  const pages = JSON.parse(execFileSync('gh', [
    'api',
    `repos/${process.env.REPOSITORY}/actions/runs/${runId}/jobs?per_page=100`,
    '--paginate',
    '--slurp'
  ], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
    maxBuffer: 10 * 1024 * 1024
  }));
  return pages.flat();
}

function main() {
  const eventName = process.env.EVENT_NAME;
  const releaseConclusion = process.env.RELEASE_CONCLUSION;
  const jobs = eventName === 'workflow_run' && releaseConclusion === 'success'
    ? readReleaseJobs()
    : [];
  const result = resolveGalleryDeployment({
    eventName,
    releaseConclusion,
    manualSha: process.env.MANUAL_SHA,
    releaseSha: process.env.RELEASE_HEAD_SHA,
    jobs
  });
  const output = process.env.GITHUB_OUTPUT;
  if (!output) throw new Error('GitHub Actions output file is unavailable');

  appendFileSync(output, `deploy=${result.deploy}\n`);
  if (result.deploy) appendFileSync(output, `sha=${result.sha}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
