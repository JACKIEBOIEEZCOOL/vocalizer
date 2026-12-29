import pg from 'pg'
import { readFile } from 'node:fs/promises'

if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL to the Render Postgres internal URL.')
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 6,
  connectionTimeoutMillis: 8000,
  statement_timeout: 15000,
})
pool.on('error', err => console.error('Idle database client error', err.code))

// D1 serialized writes protect the classroom size and storage checks. Use the
// same transaction lock for writes across processes during a rolling deploy.
async function transaction(work) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(2141808)')
    const response = await work(client)
    await client.query('COMMIT')
    return response
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('Database write failed', err.code)
    throw err
  } finally {
    client.release()
  }
}

export async function migrate() {
  const names = ['0001_limits', '0002_classroom', '0003_prepared', '0004_lessons', '0005_reply_languages', '0006_dialogue', '0007_review']
  const scripts = await Promise.all(names.map(name => readFile('../drizzle/' + name + '.sql', 'utf8')))
  await transaction(async client => {
    for (const script of scripts) {
      await client.query(script.replaceAll('ADD COLUMN ', 'ADD COLUMN IF NOT EXISTS ').replace(/\bBLOB\b/g, 'BYTEA')
        .replace(/\b(expires|created|reserved) INTEGER/g, '$1 BIGINT'))
    }
  })
}

// Translate the fixed SQL constructs used by the three worker handlers.
// All values, including JSON recipient snapshots, remain bind parameters.
function dialect(query) {
  let index = 0
  let text = query.trim()
  if (text.startsWith('INSERT OR IGNORE INTO ')) {
    text = text.replace('INSERT OR IGNORE', 'INSERT') + ' ON CONFLICT DO NOTHING'
  }
  return text
    .replaceAll('json_each(?)', 'jsonb_array_elements(?::jsonb)')
    .replaceAll("json_extract(j.value,'$.id')", "(j.value->>'id')")
    .replaceAll("json_extract(j.value,'$.rev')", "(j.value->>'rev')::integer")
    .replaceAll("json_extract(value,'$.id')", "(value->>'id')")
    .replace(/\?/g, () => '$' + ++index)
}

function normalize(row) {
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === 'boolean') row[key] = Number(value)
    if (key === 'expires' || key === 'created') row[key] = Number(value)
  }
  return row
}

function prepare(query) {
  const text = dialect(query)
  return {
    bind(...args) {
      const values = args.map(arg => arg instanceof ArrayBuffer ? Buffer.from(arg) : arg)
      async function execute(client) {
        const { rowCount, rows } = await client.query(text, values)
        return { results: rows.map(normalize), meta: { changes: rowCount } }
      }
      const run = () => text.startsWith('SELECT ') ? execute(pool) : transaction(execute)
      return { execute, run, all: run, first: async () => (await run()).results[0] ?? null }
    },
  }
}

function batch(statements) {
  return transaction(async client => {
    const results = []
    for (const statement of statements) results.push(await statement.execute(client))
    return results
  })
}
export const env = { DB: { prepare, batch }, SARVAM_API_KEY: process.env.SARVAM_API_KEY }
