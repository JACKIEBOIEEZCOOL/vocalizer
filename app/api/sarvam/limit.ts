import { env } from 'cloudflare:workers'
export async function reserveCall() {
  const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10)
  const limit = await env.DB.prepare(
    `INSERT INTO usage_counter(scope,period,daily,total) VALUES('public',?,1,1)
       ON CONFLICT(scope) DO UPDATE SET daily=CASE WHEN period=excluded.period THEN daily+1 ELSE 1 END, period=excluded.period,total=total+1
       WHERE total<180 AND (period<>excluded.period OR daily<60) RETURNING daily`,
  )
    .bind(day)
    .first()
  return !!limit
}
