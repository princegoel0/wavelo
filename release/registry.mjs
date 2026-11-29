import { verify, X509Certificate } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { verifyReleaseManifest } from './manifest.mjs';

const provenancePredicateType = 'https://slsa.dev/provenance/v1';
const releaseWorkflow = '.github/workflows/release.yml';

function assertHttpsUrl(value, label) {
  const url = new URL(value);
  if (url.protocol !== 'https:') throw new Error(`${label} must use HTTPS`);
  return url;
}

export class RegistryClient {
  constructor({ registryUrl = 'https://registry.npmjs.org', fetchImpl = globalThis.fetch, timeoutMs = 15_000 } = {}) {
    this.origin = assertHttpsUrl(registryUrl, 'Registry URL').origin;
    this.fetchImpl = fetchImpl;
    this.timeoutMs = timeoutMs;
  }

  async get(url, { allow404 = false } = {}) {
    const target = new URL(url, this.origin);
    if (target.origin !== this.origin) throw new Error(`Registry redirected outside ${this.origin}`);
    const response = await this.fetchImpl(target, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(this.timeoutMs)
    });
    if (response.url && new URL(response.url).origin !== this.origin) throw new Error(`Registry redirected outside ${this.origin}`);
    if (response.status === 404 && allow404) return null;
    if (!response.ok) throw new Error(`Registry GET ${target.pathname} failed with HTTP ${response.status}`);
    return response.json();
  }

  version(name, version) {
    return this.get(`/${encodeURIComponent(name)}/${encodeURIComponent(version)}`, { allow404: true });
  }

  package(name) {
    return this.get(`/${encodeURIComponent(name)}`, { allow404: true });
  }

  distTags(name) {
    return this.get(`/-/package/${encodeURIComponent(name)}/dist-tags`);
  }
}

export function assertRegistryVersion(metadata, entry) {
  if (metadata?.name !== entry.name || metadata?.version !== entry.version) {
    throw new Error(`${entry.name} registry metadata is not exactly ${entry.name}@${entry.version}`);
  }
  if (metadata.dist?.integrity !== entry.integrity) {
    throw new Error(`${entry.name}@${entry.version} registry integrity does not match the validated manifest`);
  }
  const expectedDependencies = Object.entries(entry.dependencies ?? {}).sort(([left], [right]) => left.localeCompare(right));
  const actualDependencies = Object.entries(metadata.dependencies ?? {})
    .filter(([name]) => name.startsWith('@wavelo/'))
    .sort(([left], [right]) => left.localeCompare(right));
  if (JSON.stringify(actualDependencies) !== JSON.stringify(expectedDependencies)) {
    throw new Error(`${entry.name}@${entry.version} registry dependency pins do not match the validated manifest`);
  }
  assertHttpsUrl(metadata.dist?.tarball, `${entry.name} tarball URL`);
  return metadata;
}

function decodePayload(envelope) {
  if (envelope?.payloadType !== 'application/vnd.in-toto+json' || typeof envelope.payload !== 'string') {
    throw new Error('Provenance bundle has no in-toto DSSE payload');
  }
  return { encoded: envelope.payload, statement: JSON.parse(Buffer.from(envelope.payload, 'base64').toString('utf8')) };
}

export function assertProvenanceIdentity(statement, entry, manifest, expectedRepository, expectedWorkflow = releaseWorkflow) {
  const expectedName = `pkg:npm/${entry.name}@${entry.version}`;
  const digest = Buffer.from(entry.integrity.slice('sha512-'.length), 'base64').toString('hex');
  const subject = statement.subject?.find((candidate) => {
    try {
      return decodeURIComponent(candidate.name) === expectedName && candidate.digest?.sha512 === digest;
    } catch {
      return false;
    }
  });
  if (!subject) throw new Error(`${entry.name} provenance subject or SHA-512 digest does not match the release artifact`);

  const workflow = statement.predicate?.buildDefinition?.externalParameters?.workflow;
  if (workflow?.repository !== `https://github.com/${expectedRepository}` || workflow.path !== expectedWorkflow || workflow.ref !== 'refs/heads/main') {
    throw new Error(`${entry.name} provenance was not produced by the approved main-branch release workflow`);
  }
  const sourceCommit = statement.predicate?.buildDefinition?.resolvedDependencies?.some((dependency) =>
    dependency.uri === `git+https://github.com/${expectedRepository}@refs/heads/main` && dependency.digest?.gitCommit === manifest.commit
  );
  if (!sourceCommit) throw new Error(`${entry.name} provenance does not identify release commit ${manifest.commit}`);
  return subject;
}

export function verifyDSSESignature(bundle, publicKey) {
  const { encoded, statement } = decodePayload(bundle?.dsseEnvelope);
  const payloadType = bundle.dsseEnvelope.payloadType;
  const payload = Buffer.from(encoded, 'base64');
  const preAuth = Buffer.concat([
    Buffer.from(`DSSEv1 ${payloadType.length} ${payloadType} ${payload.length} `),
    payload
  ]);
  const valid = bundle.dsseEnvelope.signatures?.some((signature) =>
    verify('sha256', preAuth, publicKey, Buffer.from(signature.sig, 'base64'))
  );
  if (!valid) throw new Error('Provenance DSSE signature is invalid');
  return statement;
}

function assertProvenanceSignature(bundle, entry, expectedRepository, expectedWorkflow) {
  const certificate = new X509Certificate(Buffer.from(bundle?.verificationMaterial?.certificate?.rawBytes ?? '', 'base64'));
  const integratedTime = bundle?.verificationMaterial?.tlogEntries?.find((item) => Number.isFinite(Number(item.integratedTime)))?.integratedTime;
  const verificationTime = integratedTime === undefined ? Date.now() : Number(integratedTime) * 1000;
  if (verificationTime < Date.parse(certificate.validFrom) || verificationTime > Date.parse(certificate.validTo)) {
    throw new Error(`${entry.name} provenance signing certificate was not valid at attestation time`);
  }
  const expectedIdentity = `URI:https://github.com/${expectedRepository}/${expectedWorkflow}@refs/heads/main`;
  if (!certificate.subjectAltName?.split(', ').includes(expectedIdentity)) {
    throw new Error(`${entry.name} provenance certificate identity does not match the release workflow`);
  }
  try {
    return verifyDSSESignature(bundle, certificate.publicKey);
  } catch (error) {
    throw new Error(`${entry.name} provenance DSSE signature is invalid`, { cause: error });
  }
}

export async function verifyProvenance(metadata, entry, manifest, { registry = new RegistryClient(), expectedRepository, expectedWorkflow = releaseWorkflow } = {}) {
  if (!expectedRepository) throw new Error('An expected GitHub repository is required for provenance verification');
  const attestations = metadata.dist?.attestations;
  if (attestations?.provenance?.predicateType !== provenancePredicateType || !attestations.url) {
    throw new Error(`${entry.name}@${entry.version} has no npm provenance attestation`);
  }
  const url = assertHttpsUrl(attestations.url, `${entry.name} attestation URL`);
  if (url.origin !== registry.origin) throw new Error(`${entry.name} attestation URL is outside the npm registry`);
  const document = await registry.get(url.href);
  const attestation = document.attestations?.find((candidate) => candidate.predicateType === provenancePredicateType);
  if (!attestation?.bundle) throw new Error(`${entry.name} SLSA provenance bundle is missing`);
  const statement = assertProvenanceSignature(attestation.bundle, entry, expectedRepository, expectedWorkflow);
  const subject = assertProvenanceIdentity(statement, entry, manifest, expectedRepository, expectedWorkflow);
  return {
    predicateType: provenancePredicateType,
    subject: decodeURIComponent(subject.name),
    digest: subject.digest.sha512,
    repository: expectedRepository,
    commit: manifest.commit
  };
}

export async function postflightRelease({
  manifest,
  tarballDir,
  root = process.cwd(),
  registry = new RegistryClient(),
  expectedRepository,
  expectedCommit,
  reportPath
}) {
  verifyReleaseManifest(manifest, { root, tarballDir, commit: expectedCommit });
  const packages = [];
  for (const entry of manifest.packages) {
    const metadata = await registry.version(entry.name, entry.version);
    assertRegistryVersion(metadata, entry);
    const provenance = await verifyProvenance(metadata, entry, manifest, { registry, expectedRepository });
    const tags = await registry.distTags(entry.name);
    if (tags?.[manifest.distTag] !== entry.version) {
      throw new Error(`${entry.name} dist-tag ${manifest.distTag} is ${tags?.[manifest.distTag] ?? 'missing'}, expected ${entry.version}`);
    }
    packages.push({
      name: entry.name,
      version: entry.version,
      integrity: metadata.dist.integrity,
      distTag: manifest.distTag,
      provenance
    });
  }
  const report = {
    schema: 'wavelo.release-postflight/v1',
    checkedAt: new Date().toISOString(),
    version: manifest.version,
    commit: manifest.commit,
    distTag: manifest.distTag,
    packages
  };
  if (reportPath) writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const manifestPath = option('--manifest');
    if (!manifestPath) throw new Error('postflight requires --manifest');
    const report = await postflightRelease({
      manifest: JSON.parse(readFileSync(manifestPath, 'utf8')),
      tarballDir: option('--tarballs'),
      expectedRepository: option('--repository') || process.env.GITHUB_REPOSITORY,
      expectedCommit: option('--commit') || process.env.GITHUB_SHA,
      reportPath: option('--output') || 'release-postflight.json',
      registry: new RegistryClient({ timeoutMs: Number(option('--request-timeout-ms') || 15_000) })
    });
    console.log(`Registry postflight passed for ${report.packages.length} packages at ${report.version}; provenance, integrity, pins and ${report.distTag} verified.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
