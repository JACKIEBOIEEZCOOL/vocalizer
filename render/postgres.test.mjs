// Run with Node 24 and a local test database. No calls to Sarvam.
import assert from 'node:assert/strict'
import test from 'node:test'
import { registerHooks } from 'node:module'
import { randomBytes } from 'node:crypto'
import pg from 'pg'

test('Quota, restart and transaction behavior on Postgres', async t => {
  const connectionString = process.env.DATABASE_URL
  assert.ok(connectionString && ['localhost', '127.0.0.1'].includes(new URL(connectionString).hostname),
    'Use a localhost test database')
  const schema = 'test_' + randomBytes(10).toString('hex')
  const admin = new pg.Client({ connectionString })
  await admin.connect()
  await admin.query('CREATE SCHEMA ' + schema)
  t.after(async () => {
    await admin.query('DROP SCHEMA ' + schema + ' CASCADE')
    await admin.end()
  })
  const url = new URL(connectionString)
  url.searchParams.set('options', '-c search_path=' + schema)
  process.env.DATABASE_URL = url.href
  registerHooks({
    resolve(name, ctx, next) {
      if (name !== 'cloudflare:workers') return next(name, ctx)
      return { shortCircuit: true, url: new URL('./postgres.mjs', import.meta.url).href }
    },
  })
  const { env, pool, migrate } = await import('./postgres.mjs')
  t.after(() => pool.end())
  const { reserveCall } = await import('../app/api/sarvam/limit.ts')
  await migrate()
  const used = await Promise.all(Array.from({ length: 65 }, reserveCall))
  assert.equal(used.filter(Boolean).length, 60)
  await migrate()
  assert.equal(await reserveCall(), false)
  await pool.query("UPDATE usage_counter SET period='yesterday', total=179")
  assert.equal(await reserveCall(), true)
  assert.equal(await reserveCall(), false)
  const row = await env.DB.prepare('SELECT daily,total FROM usage_counter').bind().first()
  assert.deepEqual(row, { daily: 1, total: 180 })
  const statement = env.DB.prepare('INSERT INTO classrooms VALUES(?,?,?,?,?)')
  const insert = statement.bind('id', 'teacher', 'invite', 'test', Date.now())
  await assert.rejects(env.DB.batch([insert, insert]), { code: '23505' })
  assert.equal((await pool.query('SELECT id FROM classrooms')).rowCount, 0)
})
