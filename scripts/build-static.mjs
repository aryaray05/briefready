import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const stagingParent = resolve(projectRoot, '.static-build');
mkdirSync(stagingParent, { recursive: true });
const stagingRoot = mkdtempSync(join(stagingParent, 'run-'));
const outputRoot = resolve(projectRoot, 'out');
const nextCli = resolve(projectRoot, 'node_modules', 'next', 'dist', 'bin', 'next');

function isInside(parent, child) {
  const fromParent = relative(parent, child);
  return fromParent !== '' && fromParent !== '..' && !fromParent.startsWith(`..${sep}`);
}

if (!isInside(projectRoot, stagingRoot) || !isInside(projectRoot, outputRoot)) {
  throw new Error('Static build paths resolved outside their expected directories.');
}

function shouldCopy(source) {
  const path = relative(projectRoot, source);
  if (!path) return true;
  const parts = path.split(sep);
  if (['.git', '.next', '.static-build', 'node_modules', 'out', 'reports', 'work'].includes(parts[0])) {
    return false;
  }
  return !(parts[0] === 'app' && parts[1] === 'api');
}

try {
  for (const entry of readdirSync(projectRoot)) {
    const source = join(projectRoot, entry);
    if (!shouldCopy(source)) continue;
    cpSync(source, join(stagingRoot, entry), { recursive: true, filter: shouldCopy });
  }

  const result = spawnSync(process.execPath, [nextCli, 'build', '--webpack'], {
    cwd: stagingRoot,
    env: { ...process.env, BRIEFREADY_STATIC_ANALYZER: 'true' },
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Static Next.js build failed with exit code ${result.status}.`);

  const stagedOutput = join(stagingRoot, 'out');
  if (!existsSync(stagedOutput)) throw new Error('Next.js completed without writing the static out/ folder.');
  if (existsSync(outputRoot)) rmSync(outputRoot, { recursive: true, force: true });
  cpSync(stagedOutput, outputRoot, { recursive: true });
  console.log(`Static GitHub Pages files written to ${outputRoot}`);
} finally {
  rmSync(stagingRoot, { recursive: true, force: true });
}
