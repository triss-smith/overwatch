import { defineConfig } from 'drizzle-kit'
import { homedir } from 'os'
import { join } from 'path'

const defaultDb = join(
  process.env.OVERWATCH_HOME ?? join(homedir(), '.overwatch'),
  'overwatch.db'
)

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'sqlite',
  dbCredentials: {
    url: process.env.OVERWATCH_DB_PATH ?? defaultDb,
  },
})
