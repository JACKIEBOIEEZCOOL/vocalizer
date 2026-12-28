import express from 'express'
import { resolve } from 'node:path'
import { pool, migrate } from './postgres.mjs'
import { POST as classroom } from '../app/api/classroom/route.ts'
import { POST as prompt } from '../app/api/prompt/route.ts'
import { POST as sarvam } from '../app/api/sarvam/route.ts'

const app = express()
const client = resolve(import.meta.dirname, 'client')
app.disable('x-powered-by')
app.use((_req, res, next) => {
  res.set('Referrer-Policy', 'no-referrer')
  res.set('X-Content-Type-Options', 'nosniff')
  res.set('Permissions-Policy', 'microphone=(self)')
  res.set('X-Frame-Options', 'DENY')
  next()
})

app.get('/healthz', async (_req, res) => {
  await pool.query('SELECT 1 FROM usage_counter LIMIT 1')
  res.json({ ok: true })
})

for (const [name, handler] of Object.entries({ classroom, prompt, sarvam })) {
  const limit = { classroom: 1320000, prompt: 100, sarvam: 640044 }[name]
  app.post('/api/' + name, express.raw({ type: () => true, limit, inflate: false }), async (req, res) => {
    const body = req.body ?? Buffer.alloc(0)
    const headers = new Headers()
    for (const key of ['content-type', 'x-phirse', 'x-phirse-turn', 'x-phirse-language', 'x-phirse-previous', 'sec-fetch-site']) {
      if (req.get(key)) headers.set(key, req.get(key))
    }
    headers.set('content-length', String(body.length))
    const response = await handler(new Request('https://internal.invalid/api/' + name, {
      headers, body, method: 'POST',
    }))
    for (const [key, value] of response.headers) res.set(key, value)
    res.status(response.status).end(Buffer.from(await response.arrayBuffer()))
  })
}

app.get(['/', '/class', '/demo'], (_req, res) => {
  res.set('Cache-Control', 'no-cache')
  res.sendFile(resolve(client, 'index.html'))
})
app.use(express.static(client, { index: false }))
app.use((err, _req, res, _next) => {
  const status = [400, 413, 415].includes(err.status) ? err.status : 503
  res.set('Cache-Control', 'no-store')
  res.status(status).json({ error: status === 413 ? 'Recording too long.' : 'Request failed.' })
})

try {
  await migrate()
} catch (err) {
  console.error('Database startup failed', err.code)
  process.exit(1)
}
const server = app.listen(Number(process.env.PORT || 10000), process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1',
  () => console.log('Phir Se ready on port', server.address().port))
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => pool.end()))
}
