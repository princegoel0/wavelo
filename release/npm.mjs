import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function npmCli() {
  const nodeDirectory = dirname(process.execPath);
  const candidates = [
    process.env.npm_execpath,
    resolve(nodeDirectory, 'node_modules/npm/bin/npm-cli.js'),
    resolve(nodeDirectory, '../lib/node_modules/npm/bin/npm-cli.js')
  ].filter(Boolean);
  const cli = candidates.find((candidate) => candidate.endsWith('.js') && existsSync(candidate));
  if (!cli) throw new Error('Unable to locate npm-cli.js; run release helpers with Node 24');
  return cli;
}

export function runNpm(args, { cwd = process.cwd(), timeoutMs = 120_000, capture = false } = {}) {
  return execFileSync(process.execPath, [npmCli(), ...args], {
    cwd,
    encoding: 'utf8',
    stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024
  });
}
