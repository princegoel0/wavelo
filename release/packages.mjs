import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Publish order is part of the recovery contract: core must exist before an adapter
// that pins it. Workflows, validators and publishers import this list instead of
// maintaining a second set of package names.
export const packageDefinitions = [
  { directory: 'core', name: '@wavelo/core' },
  { directory: 'async', name: '@wavelo/async' },
  { directory: 'vanilla', name: '@wavelo/vanilla' },
  { directory: 'web-components', name: '@wavelo/web-components' },
  { directory: 'react', name: '@wavelo/react' },
  { directory: 'vue', name: '@wavelo/vue' },
  { directory: 'svelte', name: '@wavelo/svelte' },
  { directory: 'angular', name: '@wavelo/angular' }
];

export const packageFiles = packageDefinitions.map(({ directory }) => `packages/${directory}/package.json`);

export function distTagForVersion(version) {
  return version.includes('-') ? 'next' : 'latest';
}

export function artifactName(pkg) {
  return `${pkg.name.replace(/^@/, '').replaceAll('/', '-')}-${pkg.version}.tgz`;
}

export function internalDependencies(manifest) {
  return Object.fromEntries(
    Object.entries(manifest.dependencies ?? {})
      .filter(([name]) => name.startsWith('@wavelo/'))
      .sort(([left], [right]) => left.localeCompare(right))
  );
}

export function loadReleasePackages(root = process.cwd()) {
  const packages = packageDefinitions.map(({ directory, name }) => {
    const manifestPath = `packages/${directory}/package.json`;
    const manifest = JSON.parse(readFileSync(resolve(root, manifestPath), 'utf8'));
    if (manifest.name !== name) throw new Error(`${manifestPath} names ${manifest.name}, expected ${name}`);
    if (manifest.private) throw new Error(`${manifestPath} must be public`);
    return {
      directory,
      name,
      version: manifest.version,
      manifestPath,
      manifest,
      dependencies: internalDependencies(manifest)
    };
  });
  const versions = new Set(packages.map((pkg) => pkg.version));
  if (versions.size !== 1) throw new Error(`Publishable package versions differ: ${[...versions].join(', ')}`);
  const version = packages[0].version;
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`Invalid release version: ${version}`);
  return { version, distTag: distTagForVersion(version), packages };
}
