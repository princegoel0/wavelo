import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyReleaseManifest } from './manifest.mjs';
import { runNpm } from './npm.mjs';
import { assertRegistryVersion, RegistryClient, verifyProvenance } from './registry.mjs';

export function supportsOIDCDistTags(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  if (!match) return false;
  const [, major, minor] = match.map(Number);
  if (major === 11) return minor >= 21;
  if (major === 12) return minor >= 2;
  return false;
}

export { runNpm };

export async function recoverAndPublish({
  manifestPath,
  tarballDir,
  root = process.cwd(),
  expectedRepository,
  expectedCommit,
  registry = new RegistryClient(),
  npmRunner = runNpm
}) {
  const manifest = verifyReleaseManifest(JSON.parse(readFileSync(manifestPath, 'utf8')), {
    root,
    tarballDir,
    commit: expectedCommit
  });
  if (!expectedRepository) throw new Error('An expected GitHub repository is required');
  const npmVersion = String(npmRunner(['--version'], { capture: true, timeoutMs: 15_000 })).trim();
  // OIDC dist-tag management has separate npm 11 and 12 floors. The workflow pins
  // a known-good CLI so a runner's bundled npm cannot silently fail after publishing.
  if (!supportsOIDCDistTags(npmVersion)) {
    throw new Error(`npm ${npmVersion} cannot manage dist-tags through trusted publishing; npm 11.x >=11.21.0 or 12.x >=12.2.0 is required`);
  }

  // Inspect every exact version before the first write. A matching artifact may be
  // skipped during recovery; an integrity, pin or provenance mismatch is never skipped.
  const existing = await Promise.all(manifest.packages.map(async (entry) => {
    const metadata = await registry.version(entry.name, entry.version);
    if (!metadata) return { entry, metadata: null };
    assertRegistryVersion(metadata, entry);
    await verifyProvenance(metadata, entry, manifest, { registry, expectedRepository });
    return { entry, metadata };
  }));

  const missing = existing.filter(({ metadata }) => !metadata);
  const skipped = existing.filter(({ metadata }) => metadata);
  for (const { entry } of skipped) console.log(`Skipping ${entry.name}@${entry.version}: registry integrity and provenance match.`);
  for (const { entry } of missing) {
    // The leading ./ is intentional: npm otherwise treats name-version.tgz as a
    // GitHub repository shorthand. This publishes the exact checksummed artifact.
    npmRunner(['publish', '--access', 'public', '--tag', manifest.distTag, `./${entry.file}`], {
      cwd: tarballDir,
      timeoutMs: 180_000
    });
  }

  // A partial earlier attempt can leave tags split across old and new versions. Only
  // write when the channel is not already correct: a fresh trusted publish already sets
  // its tag, and npm's separate dist-tag permission is for repairing drift.
  for (const entry of manifest.packages) {
    const tags = await registry.distTags(entry.name);
    if (tags?.[manifest.distTag] === entry.version) continue;
    npmRunner(['dist-tag', 'add', `${entry.name}@${entry.version}`, manifest.distTag], {
      cwd: root,
      timeoutMs: 60_000
    });
  }
  return { published: missing.map(({ entry }) => entry.name), skipped: skipped.map(({ entry }) => entry.name), distTag: manifest.distTag };
}

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = await recoverAndPublish({
      manifestPath: option('--manifest'),
      tarballDir: option('--tarballs') && resolve(option('--tarballs')),
      expectedRepository: option('--repository') || process.env.GITHUB_REPOSITORY,
      expectedCommit: option('--commit') || process.env.GITHUB_SHA,
      registry: new RegistryClient({ timeoutMs: Number(option('--request-timeout-ms') || 15_000) })
    });
    console.log(`Published ${result.published.length} package(s), skipped ${result.skipped.length} matching artifact(s), synchronized ${result.distTag}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
