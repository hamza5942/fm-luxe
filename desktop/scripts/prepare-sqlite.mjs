import { createRequire } from 'node:module';
import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const sqlitePackagePath = require.resolve('better-sqlite3/package.json');
const sqliteRoot = path.dirname(sqlitePackagePath);
const electronVersion = require('electron/package.json').version;
const bindingPath = path.join(sqliteRoot, 'build', 'Release', 'better_sqlite3.node');
const markerPath = path.join(sqliteRoot, `.fm-ims-electron-${process.platform}-${process.arch}.version`);
const expectedMarker = `${electronVersion}\n`;

if (existsSync(bindingPath) && existsSync(markerPath) && readFileSync(markerPath, 'utf8') === expectedMarker) {
  process.exit(0);
}

const prebuildInstall = require.resolve('prebuild-install/bin.js', { paths: [sqliteRoot] });
const cache = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../.npm-cache');
const result = spawnSync(process.execPath, [prebuildInstall, '--runtime', 'electron', '--target', electronVersion], {
  cwd: sqliteRoot,
  env: { ...process.env, npm_config_cache: cache },
  stdio: 'inherit',
});

if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status ?? 1);
writeFileSync(markerPath, expectedMarker, 'utf8');
