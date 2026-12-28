import { POST as classroom } from '../app/api/classroom/route'
import { POST as prompt } from '../app/api/prompt/route'
import { POST as sarvam } from '../app/api/sarvam/route'

export default {
  async fetch(request: Request, env: { DB: D1Database }) {
    const path = new URL(request.url).pathname
    if (path === '/healthz') {
      await env.DB.prepare('SELECT 1 FROM usage_counter LIMIT 1').first()
      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
    }
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    switch (path) {
      case '/api/classroom': return classroom(request)
      case '/api/sarvam': return sarvam(request)
      case '/api/prompt': return prompt(request)
      default: return new Response(null, { status: 404 })
    }
  },
}
