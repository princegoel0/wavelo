import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runNpm } from './npm.mjs';
import { artifactName, loadReleasePackages } from './packages.mjs';

export { runNpm };

export function packRelease({ root = process.cwd(), tarballDir, npmRunner = runNpm } = {}) {
  if (!tarballDir) throw new Error('A tarball output directory is required');
  const destination = resolve(tarballDir);
  mkdirSync(destination, { recursive: true });
  const release = loadReleasePackages(root);
  const packed = [];
  for (const pkg of release.packages) {
    const result = JSON.parse(npmRunner([
      'pack', `--workspace=${pkg.name}`, `--pack-destination=${destination}`, '--json'
    ], { cwd: root, capture: true }));
    const expected = artifactName(pkg);
    if (!Array.isArray(result) || result.length !== 1 || result[0].filename !== expected) {
      throw new Error(`npm pack for ${pkg.name} did not produce the canonical artifact ${expected}`);
    }
    const bytes = readFileSync(resolve(destination, expected));
    if (bytes.length === 0) throw new Error(`npm pack produced an empty artifact: ${expected}`);
    packed.push(expected);
  }
  return packed;
}

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const packed = packRelease({ tarballDir: option('--output') });
    console.log(`Packed ${packed.length} canonical release artifacts.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
