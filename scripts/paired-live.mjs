// Run from repository root. Offline replay by default. --live permits 50 attempts.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { bundle, provider } from './assist-provider.mjs'
const out = 'outputs/paired-50'
const {run,used,network} = provider(out,50)
const old = await bundle(true), current = await bundle()
const blocks = file => fs.readFileSync('scripts/'+file+'.txt','utf8').trim().split(/\r?\n\r?\n/)
  .map(b=>b.split(/\r?\n/).filter(l=>!l.startsWith('#')).map(l=>l.split('|')))
const legacy = Object.fromEntries(blocks('assist-cases')[1].map(([code,question,...phrases])=>{
  const topics=phrases.map((title,i)=>({id:i%4,title,description:'',question}))
  return [code,{queries:topics.slice(0,4),docs:topics.slice(4)}]
}))
const cases = Object.fromEntries(blocks('paired-cases').map(([[code,a,b,q,answer,vague,k,start,question,reply],...groups])=>{
  assert.equal(groups.length,6)
  const bank={queries:[],docs:[],tests:[]}
  for(const [id,items] of groups.entries()){
    assert.equal(items.length,4)
    const [title,description,saved,example]=items
    for(const field of items) assert(field.trim())
    const context={id,question:id<3?a:b}
    bank.queries.push({...context,title,description})
    bank.docs.push({...context,title:saved,description:example})
  }
  if(code!=='en'){
    assert.equal(Math.floor(+k/3),1-Number(q))
    assert([answer,vague,start,question,reply].every(Boolean))
    bank.tests=[
      {name:'vague',idx:+q,expected:'ask',work:{answer,explanation:vague,turns:[]}},
      {name:'correction',idx:1-Number(q),expected:'mistake-'+(+k%3),
        work:{answer:['26','13','20','2/5','1/6','2/6'][k],explanation:start,turns:[{question,reply}]}},
    ]
  }
  return [code,bank]
}))
const codes=Object.keys(cases).filter(c=>c!=='en')
assert.equal(codes.length,10)
async function compare(code,test,arm){
  const {idx,expected,name,work}=test
  // The first baseline request already used numeric option names. Preserve
  // those wire IDs in both halves of that pair. All others use lesson IDs.
  const numericIds=code===codes[0] && name==='vague'
  const mistakes=cases[code].queries.slice(3*idx,3*idx+3).map(({title,description},i)=>
    numericIds ? {title,description,id:String(i)} : {title,description})
  const lesson={question:cases[code].queries[3*idx].question,mistakes,answer:idx?'5/6':'40'}
  let response
  globalThis.fetch=async(url,init)=>{
    assert.equal(url,'https://api.sarvam.ai/v2/systemone')
    assert.equal(Boolean(JSON.parse(init.body).questions.evidence),arm==='current')
    response=await run([code,name,arm].join('-'),'systemone',init)
    return Response.json(response.data)
  }
  const scores=await (arm==='old'?old:current).compareGroups(lesson,work)
  const {answers,usage}=response.data
  return {code,name,arm,expected,shown:scores[0]?.id??'ask',abstained:!scores.length,
    raw:answers.group.choice,probabilities:answers.group.probabilities,evidence:answers.evidence?.noul,
    ms:response.ms,tokens:usage.input_tokens}
}

async function search(code){
  // Collect the actual production inputs, deduplicate across simulated searches,
  // then replay each search with its subset of the real indexed response.
  const batch=[], plans=[]
  for(const [set,source] of Object.entries({fresh:cases,legacy})){
    const {queries}=source[code]
    for(const bank of ['local','english']){
      const lang=bank==='local'?code:'en'
      const docs=source[lang].docs.map((d,i)=>({...d,lang,savedAt:10-i}))
      for(const query of queries){
        const ranked=current.rankReplies(docs,query,[code])
        assert(ranked.every(r=>!r.exact))
        const ids=ranked.map(r=>r.item.id)
        const topics=ranked.map(r=>current.topicText(r.item))
        const others=queries.filter(q=>q.id!==query.id && q.question===query.question).map(current.topicText)
        for(const arm of ['old','symmetric','current']){
          const call=()=>(arm==='old'?old:current).findRelated(query,topics,arm==='current'?others:[])
          let indices
          globalThis.fetch=async(url,init)=>{
            assert.equal(url,'https://api.sarvam.ai/v2/embeddings')
            const {model,input}=JSON.parse(init.body)
            assert.equal(model,'embeddinggemma-2')
            indices=input.map(t=>{ if(!batch.includes(t)) batch.push(t); return batch.indexOf(t) })
            return Response.json({data:input.map((_,index)=>({index,embedding:Array(768).fill(1)}))})
          }
          await call()
          plans.push({call,indices,ids,arm,set,bank,expected:query.id})
        }
      }
    }
  }
  assert.equal(batch.length,60)
  const response=await run(code+'-batch','embeddings',{method:'POST',
    headers:{'Content-Type':'application/json','api-subscription-key':process.env.SARVAM_API_KEY},
    body:JSON.stringify({model:'embeddinggemma-2',input:batch})})
  const vectors=new Map(response.data.data.map(r=>[r.index,r.embedding]))
  assert.equal(vectors.size,batch.length)
  const rows=[]
  for(const {call,indices,ids,arm,set,bank,expected} of plans){
    globalThis.fetch=async(_,init)=>{
      assert.deepEqual(JSON.parse(init.body).input,indices.map(i=>batch[i]))
      return Response.json({data:indices.map((i,index)=>({index,embedding:vectors.get(i)}))})
    }
    const top=(await call()).map(i=>ids[i])
    rows.push({set,bank,arm,expected,top})
  }
  return {code,ms:response.ms,tokens:response.data.usage.prompt_tokens,rows}
}
const results={prism:[],search:[]}
try{
  for(const [i,code] of codes.entries()){
    for(const test of cases[code].tests){
      for(const arm of i%2?['current','old']:['old','current']){
        const row=await compare(code,test,arm)
        results.prism.push(row)
        console.log(code,test.name,arm,row.shown,row.expected===row.shown?'ok':'MISS')
      }
    }
    const result=await search(code)
    results.search.push(result)
    console.log(code,'search',result.ms,'ms')
  }
  assert.equal(used.length,50)
  fs.writeFileSync(out+'/results.json',JSON.stringify(results,null,2)+'\n')
}catch(e){
  console.error('Stopped:',String(e.message).slice(0,320))
  process.exitCode=1
}finally{globalThis.fetch=network;console.log('Attempts recorded:',used.length)}
