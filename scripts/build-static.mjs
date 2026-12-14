import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = process.cwd();
const stashDir = path.join(rootDir, '.static-build-stash');
const nextDir = path.join(rootDir, '.next');
const outDir = path.join(rootDir, 'out');

const targets = [
  {
    src: path.join(rootDir, 'src', 'app', 'api'),
    stash: path.join(stashDir, 'api')
  },
  {
    src: path.join(rootDir, 'src', 'middleware.ts'),
    stash: path.join(stashDir, 'middleware.ts')
  }
];

function moveSafe(from, to) {
  if (!fs.existsSync(from)) return false;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (err) {
    if (err && (err.code === 'EXDEV' || err.code === 'EPERM' || err.code === 'EBUSY')) {
      fs.cpSync(from, to, { recursive: true, force: true });
      fs.rmSync(from, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
  return true;
}

function restoreAll() {
  for (const item of targets) {
    if (fs.existsSync(item.stash)) {
      if (fs.existsSync(item.src)) {
        fs.rmSync(item.src, { recursive: true, force: true });
      }
      moveSafe(item.stash, item.src);
    }
  }
  if (fs.existsSync(stashDir)) {
    fs.rmSync(stashDir, { recursive: true, force: true });
  }
}

// Recover if an earlier interrupted static build left items in stash
restoreAll();

const moved = [];
let buildStatus = 1;

try {
  fs.rmSync(nextDir, { recursive: true, force: true });
  fs.rmSync(outDir, { recursive: true, force: true });

  for (const item of targets) {
    if (moveSafe(item.src, item.stash)) {
      moved.push(item.src);
    }
  }

  console.log('[build-static] Running static Next.js export (0 Vercel Functions / 0s Fluid CPU)...');

  const isWin = process.platform === 'win32';
  const result = spawnSync(
    isWin ? 'cmd.exe' : 'npx',
    isWin ? ['/d', '/s', '/c', 'npx next build'] : ['next', 'build'],
    {
      cwd: rootDir,
      stdio: 'inherit',
      env: {
        ...process.env,
        NEXT_STATIC_EXPORT: 'true'
      }
    }
  );

  buildStatus = typeof result.status === 'number' ? result.status : 1;
} finally {
  restoreAll();
}

if (buildStatus !== 0) {
  process.exit(buildStatus);
}

console.log('[build-static] Static export ready in ./out (all server API routes restored).');
