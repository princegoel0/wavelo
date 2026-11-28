import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { artifactName, distTagForVersion, loadReleasePackages } from './packages.mjs';

export const manifestSchema = 'wavelo.release-manifest/v1';

export function checksums(bytes) {
  return {
    sha256: createHash('sha256').update(bytes).digest('hex'),
    integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`
  };
}

function assertCommit(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) throw new Error('A full release commit SHA is required');
}

export function verifyReleaseManifest(manifest, { root = process.cwd(), tarballDir, commit } = {}) {
  if (!tarballDir) throw new Error('A release tarball directory is required');
  const release = loadReleasePackages(root);
  if (manifest?.schema !== manifestSchema) throw new Error(`Unsupported release manifest schema: ${manifest?.schema}`);
  if (manifest.version !== release.version) throw new Error(`Manifest version ${manifest.version} does not match ${release.version}`);
  if (manifest.distTag !== distTagForVersion(release.version)) {
    throw new Error(`Manifest dist-tag ${manifest.distTag} does not match ${release.version}`);
  }
  assertCommit(manifest.commit);
  if (commit && manifest.commit !== commit) throw new Error(`Manifest commit ${manifest.commit} does not match ${commit}`);
  if (!Array.isArray(manifest.packages) || manifest.packages.length !== release.packages.length) {
    throw new Error(`Manifest must contain exactly ${release.packages.length} publishable packages`);
  }

  const available = new Set(readdirSync(tarballDir).filter((file) => file.endsWith('.tgz')));
  const expectedFiles = new Set(release.packages.map(artifactName));
  const unexpected = [...available].filter((file) => !expectedFiles.has(file));
  if (unexpected.length > 0) throw new Error(`Release artifact directory contains non-canonical tarballs: ${unexpected.join(', ')}`);
  for (const [index, pkg] of release.packages.entries()) {
    const entry = manifest.packages[index];
    const file = artifactName(pkg);
    if (entry?.name !== pkg.name || entry?.version !== pkg.version || entry?.file !== file) {
      throw new Error(`Manifest package ${index + 1} is not ${pkg.name}@${pkg.version} (${file})`);
    }
    if (basename(entry.file) !== entry.file) throw new Error(`Unsafe tarball path in manifest: ${entry.file}`);
    if (!available.has(file)) throw new Error(`Missing validated tarball: ${file}`);
    if (JSON.stringify(entry.dependencies ?? {}) !== JSON.stringify(pkg.dependencies)) {
      throw new Error(`${pkg.name} manifest dependency pins do not match package.json`);
    }
    const bytes = readFileSync(resolve(tarballDir, file));
    const expected = checksums(bytes);
    if (entry.size !== bytes.length || entry.sha256 !== expected.sha256 || entry.integrity !== expected.integrity) {
      throw new Error(`Checksum mismatch for ${file}; refusing to use a different artifact`);
    }
  }
  return manifest;
}

export function createReleaseManifest({ root = process.cwd(), tarballDir, commit, output } = {}) {
  if (!tarballDir || !output) throw new Error('--tarballs and --output are required');
  assertCommit(commit);
  const release = loadReleasePackages(root);
  const packages = release.packages.map((pkg) => {
    const file = artifactName(pkg);
    const bytes = readFileSync(resolve(tarballDir, file));
    return {
      name: pkg.name,
      version: pkg.version,
      file,
      size: bytes.length,
      ...checksums(bytes),
      dependencies: pkg.dependencies
    };
  });
  const manifest = {
    schema: manifestSchema,
    version: release.version,
    distTag: release.distTag,
    commit,
    packages
  };
  verifyReleaseManifest(manifest, { root, tarballDir });
  writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const manifest = createReleaseManifest({
      tarballDir: option('--tarballs'),
      commit: option('--commit'),
      output: option('--output')
    });
    console.log(`Created checksum manifest for ${manifest.packages.length} packages at ${manifest.version} (${manifest.distTag}).`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
