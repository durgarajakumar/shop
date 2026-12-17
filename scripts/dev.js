const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isProd = process.argv.includes('--prod');

function startProcess(name, cwd, script) {
  const proc = spawn('npm', ['run', script], {
    cwd: path.join(rootDir, cwd),
    shell: true,
    stdio: ['inherit', 'pipe', 'pipe'],
  });

  proc.stdout.on('data', (data) => {
    const lines = data.toString().split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      console.log(`[${name}] ${line}`);
    }
  });

  proc.stderr.on('data', (data) => {
    const lines = data.toString().split(/\r?\n/).filter(Boolean);
    for (const line of lines) {
      console.error(`[${name}] ${line}`);
    }
  });

  proc.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });

  return proc;
}

const backendScript = isProd ? 'start:prod' : 'start:dev';
const frontendScript = isProd ? 'start' : 'dev';

console.log(`Starting Glorry Bibbles (${isProd ? 'production' : 'development'})...`);
const backend = startProcess('backend', 'backend', backendScript);
const frontend = startProcess('frontend', 'frontend', frontendScript);

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
