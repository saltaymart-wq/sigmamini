import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const rootDir = process.cwd();
const stashDir = path.join(rootDir, '.static-build-stash');
const nextDir = path.join(rootDir, '.next');
const outDir = path.join(rootDir, 'out');

// Avoid redundant double-build when CI already ran `npm run build:static` right before `wrangler deploy`
if (
  process.env.WRANGLER_COMMAND === 'deploy' &&
  fs.existsSync(path.join(outDir, 'index.html')) &&
  fs.existsSync(path.join(outDir, '_headers'))
) {
  console.log('[build-static] ./out already built for deploy — skipping duplicate build.');
  process.exit(0);
}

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

// Generate Cloudflare Pages helpers in ./out alongside Cloudflare Worker support
try {
  const botHtml = path.join(outDir, 'bot.html');
  if (fs.existsSync(botHtml)) {
    fs.copyFileSync(botHtml, path.join(outDir, '200.html'));
  }
  fs.writeFileSync(
    path.join(outDir, '_redirects'),
    '/admin/* /admin-panel 200\n/r/* /r 200\n',
    'utf8'
  );
  fs.writeFileSync(
    path.join(outDir, '_headers'),
    [
      '/*',
      '  X-Content-Type-Options: nosniff',
      '  X-Frame-Options: SAMEORIGIN',
      '  Referrer-Policy: strict-origin-when-cross-origin',
      '  Cache-Control: public, max-age=120, s-maxage=600, stale-while-revalidate=86400',
      '',
      '/_next/static/*',
      '  Cache-Control: public, max-age=31536000, immutable',
      '',
      '/*.png',
      '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
      '',
      '/*.jpg',
      '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
      '',
      '/*.webp',
      '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
      '',
      '/*.svg',
      '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
      '',
      '/*.ico',
      '  Cache-Control: public, max-age=604800, stale-while-revalidate=2592000',
      '',
      '/*.txt',
      '  Cache-Control: public, max-age=3600, s-maxage=86400',
      ''
    ].join('\n'),
    'utf8'
  );
} catch (cfErr) {
  console.warn('[build-static] Cloudflare asset metadata warning:', cfErr?.message || cfErr);
}

console.log('[build-static] Static export ready in ./out (all server API routes restored).');
