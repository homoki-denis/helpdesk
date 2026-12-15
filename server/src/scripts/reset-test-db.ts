// Brings the e2e test database up to date and empties it. Run via `bun run test:db:reset`,
// which loads .env.test and seeds afterwards. Refuses to touch anything but a *_test database.
import { spawnSync } from 'node:child_process'
import { prisma } from '../lib/prisma.js'

const url = process.env.DATABASE_URL
const dbName = url ? decodeURIComponent(new URL(url).pathname.slice(1)) : ''

if (process.env.NODE_ENV !== 'test' || !dbName.endsWith('_test')) {
  throw new Error(
    `Refusing to reset "${dbName}": needs NODE_ENV=test and a database name ending in _test (see .env.test)`,
  )
}

// Creates the database if it doesn't exist yet, then applies pending migrations.
const migrate = spawnSync('bunx', ['prisma', 'migrate', 'deploy', '--config', 'prisma7.config.ts'], {
  stdio: 'inherit',
})
if (migrate.status !== 0) {
  throw new Error('prisma migrate deploy failed')
}

const tables = await prisma.$queryRaw<{ tablename: string }[]>`
  SELECT tablename FROM pg_tables
  WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
`
if (tables.length > 0) {
  const list = tables.map((t) => `"public"."${t.tablename.replace(/"/g, '""')}"`).join(', ')
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`)
}
console.log(`Reset ${dbName} (${tables.length} tables truncated)`)

await prisma.$disconnect()
