import fs from 'node:fs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { build } from '../render/node_modules/esbuild/lib/main.js'

// Pin the original classifier and retrieval code for historical replay.
export async function bundle(baseline = false) {
  const js = await build({
    stdin:{contents:"export * from './app/api/classroom/assist'; export * from './app/replies'",resolveDir:process.cwd()},
    platform:'node',format:'esm',bundle:true,write:false,
    plugins:[{name:'local',setup(b){
      if (baseline) b.onLoad({filter:/[\\/]classroom[\\/]assist\.ts$/},()=>({
        contents: execFileSync('git',['show','a1b5409552cc7544edacd9c43d152e067386a98a:app/api/classroom/assist.ts'],{encoding:'utf8'}),
        loader:'ts',
      }))
      b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'local',namespace:'mock'}))
      b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:
        "export const env={SARVAM_API_KEY:process.env.SARVAM_API_KEY||'offline',DB:{prepare(){return {bind(){return {first:async()=>true}}}}}}"}))
    }}],
  })
  return import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'))
}

const network = globalThis.fetch
export function provider(out,limit) {
  const live = process.argv.includes('--live')
  const ledger = out+'/attempts.txt'
  fs.mkdirSync(out,{recursive:true})
  const used = fs.existsSync(ledger) ? fs.readFileSync(ledger,'utf8').trim().split('\n') : []
  async function run(id,endpoint,init) {
    const file = out+'/'+id+'.json'
    if(fs.existsSync(file)) {
      const cached=JSON.parse(fs.readFileSync(file))
      assert.deepEqual(cached.input,JSON.parse(init.body),'Inputs changed, refusing to reuse results')
      return cached
    }
    if(!live) throw Error('Missing cached result '+id)
    assert(process.env.SARVAM_API_KEY && used.length<limit && !used.includes(id),'Missing key, spent budget or pre-existing attempt')
    assert(['systemone','embeddings'].includes(endpoint))
    fs.writeFileSync(file+'.attempt','',{flag:'wx'})
    fs.appendFileSync(ledger,id+'\n')
    used.push(id)
    const start=performance.now()
    const response=await network('https://api.sarvam.ai/v2/'+endpoint,{...init,signal:AbortSignal.timeout(16000),redirect:'error'})
    if(!response.ok){
      const e=await response.json().catch(()=>null)
      const msg=String(e?.error?.message||e?.message||'').replaceAll(process.env.SARVAM_API_KEY,'[key]').slice(0,220)
      throw Error(id+' HTTP '+response.status+' '+msg)
    }
    const data=await response.json()
    const result={input:JSON.parse(init.body),data,ms:Math.round(performance.now()-start)}
    fs.writeFileSync(file,JSON.stringify(result),{flag:'wx'})
    return result
  }
  return {run,used,network}
}
