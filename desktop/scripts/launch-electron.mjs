import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronCli = require.resolve('electron/cli.js');
const desktopDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { ...process.env, VITE_DEV_SERVER_URL: 'http://127.0.0.1:5174' };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(process.execPath, [electronCli, '.'], { cwd: desktopDir, env, stdio: 'inherit' });
child.on('error', error => { console.error('Failed to launch Electron:', error); process.exitCode = 1; });
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 1;
});
