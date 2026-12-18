import { defineConfig } from 'drizzle-kit';

const url = process.env.TURSO_DATABASE_URL || 'file:.sqlite';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  ...(url.startsWith('file:')
    ? {
        dialect: 'sqlite' as const,
        dbCredentials: { url },
      }
    : {
        dialect: 'turso' as const,
        dbCredentials: { url, authToken: process.env.TURSO_AUTH_TOKEN },
      }),
});
