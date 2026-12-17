const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV || process.env.FORCE_PUBLIC_EXPORT);

function buildTarget(dirName, extraEnv = {}) {
  const targetDir = path.join(rootDir, dirName);
  if (!fs.existsSync(path.join(targetDir, 'package.json'))) {
    throw new Error(`Missing ${dirName}/package.json`);
  }
  if (!fs.existsSync(path.join(targetDir, 'node_modules'))) {
    console.log(`[build] Installing ${dirName} dependencies...`);
    execSync('npm install --no-audit --no-fund', { cwd: targetDir, stdio: 'inherit' });
  }
  console.log(`[build] Building ${dirName}...`);
  execSync('npm run build', {
    cwd: targetDir,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

buildTarget('backend');

if (isVercel) {
  console.log('[build] Exporting Next.js frontend to public/ for Vercel...');
  buildTarget('frontend', { NEXT_STATIC_EXPORT: 'true' });

  const outDir = path.join(rootDir, 'frontend', 'out');
  const publicDir = path.join(rootDir, 'public');
  if (!fs.existsSync(outDir)) {
    throw new Error('Expected frontend/out directory was not generated');
  }
  fs.rmSync(publicDir, { recursive: true, force: true });
  fs.cpSync(outDir, publicDir, { recursive: true });
  console.log('[build] Copied frontend/out -> public/ successfully.');
} else {
  buildTarget('frontend');
}
