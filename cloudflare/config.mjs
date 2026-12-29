import { writeFileSync } from 'node:fs'
const id = process.argv[2]
if (!id || !/^[0-9a-f-]{36}$/.test(id)) throw new Error('Supply the classroom D1 database UUID')
const config = {
  name: 'phir-se-classroom',
  main: 'worker.ts',
  compatibility_date: '2026-05-15',
  workers_dev: true,
  preview_urls: false,
  assets: {
    binding: 'ASSETS',
    directory: '../render/dist/client',
    not_found_handling: 'single-page-application',
    run_worker_first: ['/walkthrough.mp4', '/api/*', '/healthz'],
  },
  d1_databases: [{
    binding: 'DB',
    database_name: 'phir-se-classroom',
    database_id: id,
    migrations_dir: '../drizzle',
  }],
}
writeFileSync(new URL('wrangler.json', import.meta.url), JSON.stringify(config, null, 2))
