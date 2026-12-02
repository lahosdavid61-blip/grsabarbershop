import fs from 'node:fs/promises';
import path from 'node:path';
import pg from 'pg';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL before applying migrations.');
const db = await pool.connect();
try {
  await db.query('begin');
  await db.query('select pg_advisory_xact_lock(1402601)');
  await db.query('create schema if not exists studio');
  await db.query('create table if not exists studio.migrations (filename text primary key, applied_at timestamptz default now())');
  const dir = path.resolve('db/migrations');
  for (const file of (await fs.readdir(dir)).filter(f => f.endsWith('.sql')).sort()) {
    const seen = await db.query('select 1 from studio.migrations where filename=$1',[file]);
    if (seen.rowCount) continue;
    await db.query(await fs.readFile(path.join(dir,file),'utf8'));
    await db.query('insert into studio.migrations(filename) values($1)',[file]);
    console.log('Applied',file);
  }
  await db.query('commit');
} catch (error) {
  await db.query('rollback');
  throw error;
} finally { db.release(); await pool.end(); }
