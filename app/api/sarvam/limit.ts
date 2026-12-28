import { env } from 'cloudflare:workers'
export async function reserveCall() {
  const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10)
  const limit = await env.DB.prepare(
    `INSERT INTO usage_counter(scope,period,daily,total) VALUES('public',?,1,1)
       ON CONFLICT(scope) DO UPDATE SET daily=CASE WHEN usage_counter.period=excluded.period THEN usage_counter.daily+1 ELSE 1 END, period=excluded.period,total=usage_counter.total+1
       WHERE usage_counter.total<180 AND (usage_counter.period<>excluded.period OR usage_counter.daily<60) RETURNING daily`,
  )
    .bind(day)
    .first()
  return !!limit
}
