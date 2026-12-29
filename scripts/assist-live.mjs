// Run from repo root. Offline by default. Live mode uses a maximum of 33 direct calls.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { bundle, provider } from './assist-provider.mjs'
const out = 'outputs/assist-33'
const pilot = process.argv.includes('--pilot')
const raw = fs.readFileSync('scripts/assist-cases.txt','utf8').trim().split(/\r?\n\r?\n/)
const [speeches, texts] = raw.map(part => Object.fromEntries(part.split(/\r?\n/).slice(1).map(l => {
  const [code,...parts] = l.split('|')
  return [code, parts]
})))
const codes = Object.keys(speeches)
assert.equal(codes.length,11)
for (const code of codes) {
  assert.equal(texts[code].length,9)
  assert.equal(speeches[code].length,4)
}
const prior = JSON.parse(fs.readFileSync('scripts/native-results.json')).results
const {compareGroups,findRelated,rankReplies,topicText}=await bundle(true)
const {run,used,network}=provider(out,33)
const kinds = ['divide','reject','checked','sign']
async function prism(code,test){
  const [vague,start,question,correction]=speeches[code]
  const previous=prior.find(r=>r.code===code && r.expected==='ask')
  const work={answer:'3',explanation:test==='vague' ? vague||previous.text : start,turns:test==='vague'?[]:[
    {question,reply:correction||prior.find(r=>r.code===code && r.expected==='reject').text}]}
  let response
  globalThis.fetch=async(url,init)=>{
    assert.equal(url,'https://api.sarvam.ai/v2/systemone')
    response=await run(code+'-'+test,'systemone',init)
    return Response.json(response.data)
  }
  const scores=await compareGroups(undefined,work)
  return {code,test,expected:test==='vague'?'ask':'reject',top:scores[0].id,scores,work,
    prior105b:test==='vague'?previous?.model:undefined,ms:response.ms,usage:response.data.usage}
}
// Combine the four query embeddings and the two four-document banks in a single
// HTTP request per language. Feed the vectors back through production findRelated.
async function search(code){
  const [problem,...phrases]=texts[code]
  const contexts=(values,q)=>values.map((title,i)=>({title,question:q,description:'',id:kinds[i]}))
  const queries=contexts(phrases.slice(0,4),problem)
  const banks={local:contexts(phrases.slice(4),problem)}
  if(code!=='en') banks.english=contexts(texts.en.slice(5),texts.en[0])
  const batch=[]
  const plans=[]
  for(const [bank,docs] of Object.entries(banks)){
    for(const query of queries){
      const saved=docs.map((d,i)=>({...d,lang:bank==='local'?code:'en',savedAt:4-i}))
      const local=rankReplies(saved,query,[code])
      const topics=local.map(r=>topicText(r.item))
      let indices
      globalThis.fetch=async(url,init)=>{
        assert.equal(url,'https://api.sarvam.ai/v2/embeddings')
        const {model,input}=JSON.parse(init.body)
        assert.equal(model,'embeddinggemma-2')
        indices=input.map(t=>{if(!batch.includes(t))batch.push(t);return batch.indexOf(t)})
        return Response.json({data:input.map((_,index)=>({index,embedding:Array(768).fill(1)}))})
      }
      await findRelated(query,topics)
      plans.push({bank,query,local,topics,indices})
    }
  }
  assert.equal(batch.length,code==='en'?8:12)
  const response=await run(code+'-search','embeddings',{method:'POST',
    headers:{'Content-Type':'application/json','api-subscription-key':process.env.SARVAM_API_KEY},
    body:JSON.stringify({model:'embeddinggemma-2',input:batch})})
  const vectors=new Map(response.data.data.map(r=>[r.index,r.embedding]))
  assert.equal(vectors.size,batch.length)
  const rows=[]
  for(const {bank,query,local,topics,indices} of plans){
    globalThis.fetch=async()=>Response.json({data:indices.map((key,index)=>({index,embedding:vectors.get(key)}))})
    const top=await findRelated(query,topics)
    const order=top.map(i=>local[i].item.id)
    const baseline=local.map(r=>r.item.id)
    const scores=indices.slice(1).map((key,i)=>({
      id:baseline[i],score:vectors.get(key).reduce((s,x,j)=>s+x*vectors.get(indices[0])[j],0) / (Math.hypot(...vectors.get(key))*Math.hypot(...vectors.get(indices[0])))
    })).sort((a,b)=>b.score-a.score)
    rows.push({bank,expected:query.id,rank:order.includes(query.id)?order.indexOf(query.id)+1:4,
      localRank:baseline.indexOf(query.id)+1,baseline,scores})
  }
  return {code,rows,ms:response.ms,usage:response.data.usage}
}
const results={prism:[],embeddings:[]}
try{
  for(const code of pilot?['hi']:codes) {
    for(const test of ['vague','correction','search']){
      if(pilot && test==='correction')continue
      const row= test==='search'?await search(code):await prism(code,test)
      results[test==='search'?'embeddings':'prism'].push(row)
      console.log(code,test,row.ms,row.top||row.rows.map(r=>r.rank).join(' '))
    }
  }
  fs.writeFileSync(out+(pilot?'/pilot.json':'/results.json'),JSON.stringify(results,null,2)+'\n')
}catch(e){
  console.error('Stopped:',String(e.message).slice(0,320))
  process.exitCode=1
}finally{globalThis.fetch=network;console.log('Attempts recorded:',used.length)}
