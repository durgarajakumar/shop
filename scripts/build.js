const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

function buildTarget(dirName) {
  const targetDir = path.join(rootDir, dirName);
  if (!fs.existsSync(path.join(targetDir, 'package.json'))) {
    throw new Error(`Missing ${dirName}/package.json`);
  }
  if (!fs.existsSync(path.join(targetDir, 'node_modules'))) {
    console.log(`[build] Installing ${dirName} dependencies...`);
    execSync('npm install --no-audit --no-fund', { cwd: targetDir, stdio: 'inherit' });
  }
  console.log(`[build] Building ${dirName}...`);
  execSync('npm run build', { cwd: targetDir, stdio: 'inherit' });
}

buildTarget('backend');
buildTarget('frontend');
