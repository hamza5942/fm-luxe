import bcrypt from 'bcryptjs';
import { closePostgresPool, createPostgresPool, runPostgresMigrations } from './index.js';

const pool = createPostgresPool();
try {
  await runPostgresMigrations(pool);
  const insert = `INSERT INTO users (email, password_hash, role, full_name, active, is_active)
    VALUES ($1, $2, $3, $4, TRUE, TRUE)
    ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash,
      role=EXCLUDED.role, full_name=EXCLUDED.full_name, active=TRUE, is_active=TRUE`;
  for (const account of [
    { email: 'admin@gmail.com', role: 'ADMIN' as const },
    { email: 'test@gmail.com', role: 'EMPLOYEE' as const },
  ]) {
    const passwordHash = await bcrypt.hash('12345678', 12);
    await pool.query(insert, [account.email, passwordHash, account.role, account.role === 'ADMIN' ? 'FM Luxe Admin' : 'FM Luxe Employee']);
    console.log(`Configured ${account.role} account ${account.email}`);
  }
} finally {
  await closePostgresPool();
}
