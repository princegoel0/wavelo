import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadReleasePackages } from '../release/packages.mjs';
import { RegistryClient } from '../release/registry.mjs';

const localOnly = process.argv.includes('--local-only');
const release = loadReleasePackages();
const { version, packages } = release;
const rootManifest = JSON.parse(readFileSync('package.json', 'utf8'));
if (rootManifest.version !== version) throw new Error(`Root package version ${rootManifest.version} does not match ${version}`);

for (const pkg of packages) {
  for (const [dependency, dependencyVersion] of Object.entries(pkg.dependencies)) {
    if (dependencyVersion !== version) throw new Error(`${pkg.name} depends on ${dependency}@${dependencyVersion}, expected ${version}`);
  }
}

const docsManifest = JSON.parse(readFileSync('apps/docs/package.json', 'utf8'));
const lockfile = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const workspaceManifests = [
  { path: '', manifest: rootManifest },
  { path: 'apps/docs', manifest: docsManifest },
  ...packages.map((pkg) => ({ path: pkg.directory ? `packages/${pkg.directory}` : '', manifest: pkg.manifest }))
];
if (lockfile.version !== version) throw new Error(`package-lock.json records ${lockfile.version}, expected ${version}`);
for (const { path, manifest } of workspaceManifests) {
  if (manifest.version !== version) throw new Error(`${path || 'root'} manifest records ${manifest.version}, expected ${version}`);
  const locked = lockfile.packages[path];
  if (locked?.name !== manifest.name || locked?.version !== version) {
    throw new Error(`package-lock.json has a stale ${path || 'root'} workspace entry; expected ${manifest.name}@${version}`);
  }
  for (const [dependency, dependencyVersion] of Object.entries(locked?.dependencies ?? {})) {
    if (dependency.startsWith('@wavelo/') && dependencyVersion !== version) {
      throw new Error(`package-lock.json records ${manifest.name} -> ${dependency}@${dependencyVersion}, expected ${version}`);
    }
  }
}

const changelog = readFileSync('CHANGELOG.md', 'utf8');
if (!/^## \[Unreleased\]\s*$/m.test(changelog)) throw new Error('CHANGELOG.md must start with an ## [Unreleased] section');
const section = (heading) => {
  const lines = changelog.split(/\r?\n/);
  const start = lines.indexOf(heading);
  if (start < 0) return '';
  const end = lines.findIndex((line, index) => index > start && /^##\s+/.test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
};
if (!/^-\s+\S/m.test(section('## [Unreleased]'))) throw new Error('The Unreleased changelog section must contain at least one entry');
if (!/^-\s+\S/m.test(section(`## [${version}]`))) throw new Error(`CHANGELOG.md must have a non-empty ## [${version}] section`);

const galleryPath = 'apps/docs/dist/index.html';
if (!existsSync(galleryPath)) throw new Error('The built gallery is missing; run npm run docs:build before release validation');
const gallery = readFileSync(galleryPath, 'utf8');
if (!gallery.includes(`badge-version">v${version}</span>`)) throw new Error(`Gallery badge does not match root package version ${version}`);
const gallerySource = readFileSync('apps/docs/src/index.ts', 'utf8');
if (!gallerySource.includes('readFileSync') || !gallerySource.includes('package.json') || /const version\s*=\s*['"]\d/.test(gallerySource)) {
  throw new Error('The gallery version must be derived from root package metadata, not hard-coded');
}

const examplesRoot = 'examples';
const exampleProjects = readdirSync(examplesRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(resolve(examplesRoot, entry.name, 'package.json')))
  .map((entry) => entry.name);
if (exampleProjects.length === 0) throw new Error('No example projects were found');
for (const project of exampleProjects) {
  const manifest = JSON.parse(readFileSync(resolve(examplesRoot, project, 'package.json'), 'utf8'));
  for (const [dependency, dependencyVersion] of Object.entries(manifest.dependencies ?? {})) {
    if (dependency.startsWith('@wavelo/') && dependencyVersion !== version) {
      throw new Error(`examples/${project} depends on ${dependency}@${dependencyVersion}, expected ${version}`);
    }
  }
  const readmePath = resolve(examplesRoot, project, 'README.md');
  if (existsSync(readmePath)) {
    const readme = readFileSync(readmePath, 'utf8');
    for (const match of readme.matchAll(/@wavelo\/[\w-]+@(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/g)) {
      if (match[1] !== version) throw new Error(`examples/${project}/README.md stamps ${match[0]}, expected ${version}`);
    }
  }
}

const examplesReadme = readFileSync('examples/README.md', 'utf8');
if (!examplesReadme.includes(`local ${version} tarballs`)) throw new Error(`examples/README.md does not stamp local ${version} tarballs`);
const customization = readFileSync('docs/COMPONENT_CUSTOMIZATION_API.md', 'utf8');
if (!customization.includes(`**Version Alignment:** Wavelo ${version}`)) throw new Error(`Customization API document does not stamp Wavelo ${version}`);
const bundleDoc = readFileSync('docs/BUNDLE_SIZE.md', 'utf8');
if (!bundleDoc.includes(`this ${version} build measures`)) throw new Error(`Bundle-size document does not stamp the ${version} build`);

const published = [];
const unregistered = [];
if (!localOnly) {
  const registry = new RegistryClient();
  for (const pkg of packages) {
    if (!(await registry.package(pkg.name))) unregistered.push(pkg.name);
    const metadata = await registry.version(pkg.name, version);
    if (metadata) published.push(pkg.name);
  }
  if (unregistered.length > 0) {
    throw new Error(`These packages do not exist on npm yet, so a trusted publisher cannot be configured for them: ${unregistered.join(', ')}. Publish a placeholder release through the owner-approved setup process and configure the publisher before this workflow can publish provenance.`);
  }
  if (published.length > 0) throw new Error(`These exact package versions are already published: ${published.join(', ')}. Recover from the original release run rather than starting a new one.`);
}

console.log(`Release version ${version} is aligned across ${packages.length} packages, the lockfile, changelog, gallery, examples and version-stamped documents${localOnly ? '' : ', and is not published'}.`);
