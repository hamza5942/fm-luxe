import { existsSync, readFileSync } from 'node:fs';
import { createPostgresPool, runPostgresMigrations, closePostgresPool } from '@fm-ims/db';

const envFile = new URL('../.env', import.meta.url);
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2').replace(/\s+#.*$/, '');
  }
}

try {
  const pool = createPostgresPool();
  await runPostgresMigrations(pool);
  console.log('PostgreSQL migrations applied successfully.');
} finally {
  await closePostgresPool();
}
