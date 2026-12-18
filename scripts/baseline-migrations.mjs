import { createClient } from '@libsql/client';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

// One-time bridge for databases originally initialized with db:push.
// Never run historical SQL against an existing database.
if (existsSync('.env')) process.loadEnvFile('.env');
const apply = process.argv.includes('--apply');
if (process.argv.slice(2).some(arg => arg !== '--apply')) {
  throw new Error('Usage: pnpm db:baseline [--apply]');
}
const client = createClient({
  url: process.env.TURSO_DATABASE_URL || 'file:.sqlite',
  authToken: process.env.TURSO_AUTH_TOKEN,
});
const snapshot = JSON.parse(readFileSync('drizzle/meta/0009_snapshot.json', 'utf8'));
const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8'));
const entries = journal.entries.filter(entry => entry.idx <= 9);
const quote = name => `"${name.replaceAll('"', '""')}"`;

try {
  const tx = await client.transaction(apply ? 'write' : 'read');
  try {
    const tables = await tx.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
    const names = new Set(tables.rows.map(row => row.name));
    if (!names.has('__drizzle_migrations')) {
      throw new Error('Migration history table is missing. Run db:migrate once before baselining.');
    }
    const history = await tx.execute('SELECT id FROM __drizzle_migrations LIMIT 1');
    if (history.rows.length) throw new Error('Migration history is not empty; refusing to overwrite it.');
    if (names.has('recipe_links')) {
      throw new Error('recipe_links already exists; this database needs a separate history review.');
    }
    const nullableDifferences = [];
    for (const table of Object.values(snapshot.tables)) {
      if (!names.has(table.name)) throw new Error(`Missing table: ${table.name}. Refusing to baseline.`);
      const result = await tx.execute(`PRAGMA table_info(${quote(table.name)})`);
      for (const column of Object.values(table.columns)) {
        const actual = result.rows.find(row => row.name === column.name);
        if (!actual || String(actual.type).toLowerCase() !== column.type.toLowerCase()
          || (column.primaryKey && !actual.pk)) {
          throw new Error(`Incompatible column: ${table.name}.${column.name}. Refusing to baseline.`);
        }
        if (column.notNull && !actual.notnull && !actual.pk) {
          nullableDifferences.push(`${table.name}.${column.name}`);
        }
      }
    }
    console.log('Existing tables and column definitions are compatible with migration 0009.');
    console.log('Baseline assumes these historical schema changes were already applied using db:push.');
    if (nullableDifferences.length) {
      console.warn('Existing nullable columns differ from the historical snapshot (left unchanged):');
      console.warn(nullableDifferences.join(', '));
    }
    if (apply) {
      for (const entry of entries) {
        const sql = readFileSync(`drizzle/${entry.tag}.sql`, 'utf8');
        const hash = createHash('sha256').update(sql).digest('hex');
        await tx.execute({
          sql: 'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)',
          args: [hash, entry.when],
        });
      }
      await tx.commit();
      console.log('Recorded migrations 0000–0009. No application tables or data were changed.');
      console.log('Next: pnpm db:migrate');
    } else {
      await tx.rollback();
      console.log('Dry run only. Back up the database, then run: pnpm db:baseline --apply');
    }
  } finally {
    tx.close();
  }
} finally {
  client.close();
}
