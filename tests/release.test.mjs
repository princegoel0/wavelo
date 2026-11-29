import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifactName, distTagForVersion, packageDefinitions } from '../release/packages.mjs';
import { createReleaseManifest, verifyReleaseManifest } from '../release/manifest.mjs';
import { recoverAndPublish, supportsOIDCDistTags } from '../release/publish.mjs';
import { assertProvenanceIdentity, assertRegistryVersion, verifyDSSESignature } from '../release/registry.mjs';

const commit = 'a'.repeat(40);

function fixture(version = '1.0.0') {
  const root = mkdtempSync(join(tmpdir(), 'wavelo-release-test-'));
  const tarballDir = join(root, 'tarballs');
  mkdirSync(tarballDir, { recursive: true });
  for (const { directory, name } of packageDefinitions) {
    const packageDirectory = join(root, 'packages', directory);
    mkdirSync(packageDirectory, { recursive: true });
    const dependencies = directory === 'core' ? {} : { '@wavelo/core': version };
    writeFileSync(join(packageDirectory, 'package.json'), JSON.stringify({ name, version, private: false, dependencies }));
    writeFileSync(join(tarballDir, artifactName({ name, version })), `artifact:${name}`);
  }
  return { root, tarballDir };
}

function clean(root) {
  rmSync(root, { recursive: true, force: true });
}

test('stable and prerelease versions select immutable npm channels', () => {
  assert.equal(distTagForVersion('1.0.0'), 'latest');
  assert.equal(distTagForVersion('1.0.0-rc.1'), 'next');
});

test('OIDC dist-tag support rejects unsupported npm minor and major versions', () => {
  assert.equal(supportsOIDCDistTags('11.20.9'), false);
  assert.equal(supportsOIDCDistTags('11.21.0'), true);
  assert.equal(supportsOIDCDistTags('12.0.0'), false);
  assert.equal(supportsOIDCDistTags('12.1.9'), false);
  assert.equal(supportsOIDCDistTags('12.2.0'), true);
  assert.equal(supportsOIDCDistTags('12.2.0-beta.1'), false);
  assert.equal(supportsOIDCDistTags('13.0.0'), false);
});

test('release manifests bind every canonical tarball to checksums pins and commit', t => {
  const { root, tarballDir } = fixture();
  t.after(() => clean(root));
  const output = join(root, 'release-manifest.json');
  const manifest = createReleaseManifest({ root, tarballDir, commit, output });
  assert.equal(manifest.packages.length, packageDefinitions.length);
  assert.equal(manifest.distTag, 'latest');
  assert.deepEqual(verifyReleaseManifest(JSON.parse(readFileSync(output, 'utf8')), { root, tarballDir, commit }), manifest);
  assert.throws(() => verifyReleaseManifest(manifest, { root, tarballDir, commit: 'b'.repeat(40) }), /does not match/);
});

test('release manifests refuse changed bytes and non-canonical artifacts', t => {
  const { root, tarballDir } = fixture();
  t.after(() => clean(root));
  const manifest = createReleaseManifest({ root, tarballDir, commit, output: join(root, 'release-manifest.json') });
  const file = join(tarballDir, manifest.packages[0].file);
  writeFileSync(file, 'different artifact');
  assert.throws(() => verifyReleaseManifest(manifest, { root, tarballDir, commit }), /Checksum mismatch/);
  writeFileSync(file, `artifact:${manifest.packages[0].name}`);
  writeFileSync(join(tarballDir, 'unexpected.tgz'), 'extra');
  assert.throws(() => verifyReleaseManifest(manifest, { root, tarballDir, commit }), /non-canonical/);
});

test('recovery publishes missing artifacts in canonical order and synchronizes the channel', async t => {
  const { root, tarballDir } = fixture('1.0.0-rc.1');
  t.after(() => clean(root));
  const manifestPath = join(root, 'release-manifest.json');
  const manifest = createReleaseManifest({ root, tarballDir, commit, output: manifestPath });
  const calls = [];
  const npmRunner = (args, options = {}) => {
    calls.push({ args, cwd: options.cwd });
    return args[0] === '--version' ? '11.21.0' : '';
  };
  const result = await recoverAndPublish({
    manifestPath,
    tarballDir,
    root,
    expectedRepository: 'princegoel0/wavelo',
    expectedCommit: commit,
    registry: { version: async () => null, distTags: async () => ({}) },
    npmRunner
  });
  assert.deepEqual(result.published, packageDefinitions.map(({ name }) => name));
  assert.equal(result.distTag, 'next');
  const publishes = calls.filter(({ args }) => args[0] === 'publish');
  assert.deepEqual(publishes.map(({ args }) => args.at(-1)), manifest.packages.map((entry) => `./${entry.file}`));
  assert.ok(publishes.every(({ args }) => args.includes('next')));
  assert.equal(calls.filter(({ args }) => args[0] === 'dist-tag').length, packageDefinitions.length);
});

test('publish avoids redundant dist-tag writes when the channel is already correct', async t => {
  const { root, tarballDir } = fixture();
  t.after(() => clean(root));
  const manifestPath = join(root, 'release-manifest.json');
  const manifest = createReleaseManifest({ root, tarballDir, commit, output: manifestPath });
  const calls = [];
  const npmRunner = (args) => {
    calls.push(args);
    return args[0] === '--version' ? '11.21.0' : '';
  };
  await recoverAndPublish({
    manifestPath,
    tarballDir,
    root,
    expectedRepository: 'princegoel0/wavelo',
    expectedCommit: commit,
    registry: {
      version: async () => null,
      distTags: async () => ({ latest: manifest.version })
    },
    npmRunner
  });
  assert.equal(calls.filter((args) => args[0] === 'publish').length, packageDefinitions.length);
  assert.equal(calls.filter((args) => args[0] === 'dist-tag').length, 0);
});

test('recovery refuses a registry integrity mismatch before any publish or tag write', async t => {
  const { root, tarballDir } = fixture();
  t.after(() => clean(root));
  const manifestPath = join(root, 'release-manifest.json');
  const manifest = createReleaseManifest({ root, tarballDir, commit, output: manifestPath });
  const calls = [];
  const npmRunner = (args) => { calls.push(args); return args[0] === '--version' ? '11.21.0' : ''; };
  await assert.rejects(() => recoverAndPublish({
    manifestPath,
    tarballDir,
    root,
    expectedRepository: 'princegoel0/wavelo',
    expectedCommit: commit,
    registry: {
      version: async () => ({
        name: manifest.packages[0].name,
        version: manifest.version,
        dist: { integrity: 'sha512-wrong', tarball: 'https://registry.npmjs.org/artifact.tgz' },
        dependencies: {}
      })
    },
    npmRunner
  }), /registry integrity does not match/);
  assert.equal(calls.filter((args) => args[0] === 'publish' || args[0] === 'dist-tag').length, 0);
});

test('registry validation checks exact identity integrity and internal pins', () => {
  const entry = { name: '@wavelo/core', version: '1.0.0', integrity: 'sha512-match', dependencies: {} };
  assert.doesNotThrow(() => assertRegistryVersion({
    name: entry.name,
    version: entry.version,
    dist: { integrity: entry.integrity, tarball: 'https://registry.npmjs.org/core.tgz' },
    dependencies: {}
  }, entry));
  assert.throws(() => assertRegistryVersion({
    name: entry.name,
    version: entry.version,
    dist: { integrity: 'sha512-other', tarball: 'https://registry.npmjs.org/core.tgz' },
    dependencies: {}
  }, entry), /integrity/);
});

function provenanceFixture() {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const repository = 'princegoel0/wavelo';
  const workflow = '.github/workflows/release.yml';
  const digestBytes = Buffer.alloc(64, 7);
  const entry = {
    name: '@wavelo/core',
    version: '1.0.0',
    integrity: `sha512-${digestBytes.toString('base64')}`,
    dependencies: {}
  };
  const manifest = { commit };
  const statement = {
    subject: [{ name: 'pkg:npm/%40wavelo/core@1.0.0', digest: { sha512: digestBytes.toString('hex') } }],
    predicate: {
      buildDefinition: {
        externalParameters: { workflow: { repository: `https://github.com/${repository}`, path: workflow, ref: 'refs/heads/main' } },
        resolvedDependencies: [{ uri: `git+https://github.com/${repository}@refs/heads/main`, digest: { gitCommit: commit } }]
      }
    }
  };
  const payloadType = 'application/vnd.in-toto+json';
  const payload = Buffer.from(JSON.stringify(statement));
  const preAuth = Buffer.concat([Buffer.from(`DSSEv1 ${payloadType.length} ${payloadType} ${payload.length} `), payload]);
  const bundle = {
    dsseEnvelope: {
      payloadType,
      payload: payload.toString('base64'),
      signatures: [{ sig: sign('sha256', preAuth, privateKey).toString('base64') }]
    }
  };
  return { bundle, publicKey, entry, manifest, repository, workflow, statement };
}

test('provenance DSSE signatures authenticate the exact payload and reject tampering', () => {
  const { bundle, publicKey, statement } = provenanceFixture();
  assert.deepEqual(verifyDSSESignature(bundle, publicKey), statement);
  bundle.dsseEnvelope.payload = Buffer.from('{"subject":[]}').toString('base64');
  assert.throws(() => verifyDSSESignature(bundle, publicKey), /signature is invalid/);
});

test('provenance identity binds digest workflow ref and source commit', () => {
  const { entry, manifest, repository, workflow, statement } = provenanceFixture();
  assert.doesNotThrow(() => assertProvenanceIdentity(statement, entry, manifest, repository, workflow));
  const wrongRef = structuredClone(statement);
  wrongRef.predicate.buildDefinition.externalParameters.workflow.ref = 'refs/heads/dev';
  assert.throws(() => assertProvenanceIdentity(wrongRef, entry, manifest, repository, workflow), /approved main-branch/);
  const wrongCommit = structuredClone(statement);
  wrongCommit.predicate.buildDefinition.resolvedDependencies[0].digest.gitCommit = 'b'.repeat(40);
  assert.throws(() => assertProvenanceIdentity(wrongCommit, entry, manifest, repository, workflow), /does not identify release commit/);
  const wrongDigest = structuredClone(statement);
  wrongDigest.subject[0].digest.sha512 = '0'.repeat(128);
  assert.throws(() => assertProvenanceIdentity(wrongDigest, entry, manifest, repository, workflow), /subject or SHA-512/);
});
