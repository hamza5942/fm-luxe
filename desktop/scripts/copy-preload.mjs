import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(scriptDir, '..');
const outputDir = path.join(desktopDir, 'dist-electron');
mkdirSync(outputDir, { recursive: true });
copyFileSync(path.join(desktopDir, 'electron', 'preload.cjs'), path.join(outputDir, 'preload.cjs'));
