// Replay the selected model fields through the real Worker service. No remote calls.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { build } from '../render/node_modules/esbuild/lib/main.js'
import { numberChoices, numberRequest } from '../app/api/sarvam/numbers.ts'
import { reasonRequest } from '../app/api/sarvam/reason.ts'
import { confirmation } from '../app/class/voice.ts'
import { languages } from '../app/voice-locales.ts'

const { results, commands } = JSON.parse(fs.readFileSync(new URL('native-results.json',import.meta.url)))
const js = await build({
  entryPoints:['app/api/sarvam/service.ts'],bundle:true,write:false,platform:'node',format:'esm',
  plugins:[{name:'offline-db',setup(b){
    b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'db',namespace:'fixture'}))
    b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`
      export const env = {SARVAM_API_KEY:'fixture', DB:{
        prepare(){return {bind(){return {first:async()=>({daily:1})}}}}
      }}`}))
  }}],
})
const { processSarvam } = await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].contents).toString('base64'))
const wav=Buffer.alloc(32044)
wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8)
for(const [i,n] of [16,65537,16000,32000,1048578].entries()) wav.writeUInt32LE(n,16+4*i)
wav.write('data',36); wav.writeUInt32LE(wav.length-44,40)
const originalFetch=globalThis.fetch
async function request({code,text,answer,turn='explain',previous='',model,expectedBody}) {
  const speech=answer===undefined
  const calls=[]
  globalThis.fetch=async (url,init)=>{
    if(url.endsWith('/speech-to-text')){
      calls.push({mode:init.body.get('mode'),lang:init.body.get('language_code')})
      return Response.json({transcript:text})
    }
    calls.push(JSON.parse(init.body))
    if(model===undefined) return new Response(null,{status:503})
    return Response.json({choices:[{message:{content:JSON.stringify(model)}}]})
  }
  try {
    const res=await processSarvam(new Request('https://example.invalid/api/sarvam',{
      method:'POST',headers:{'X-PhirSe':'1','X-PhirSe-Language':code,'X-PhirSe-Turn':turn,
        'X-PhirSe-Previous':previous,'Content-Type':speech?'audio/wav':'application/json'},
      body:speech?wav:JSON.stringify({text,answer})
    }))
    assert.equal(res.status,200)
    const result=await res.json()
    if(speech){
      assert.deepEqual(calls.shift(),{mode:'codemix',lang:code==='hi'&&turn!=='confirm'?'unknown':code+'-IN'})
      assert.equal(result.text,text)
    }
    assert.deepEqual(calls,expectedBody?[expectedBody]:[],text)
    return result
  } finally { globalThis.fetch=originalFetch }
}
// Teacher feedback skips student answer extraction even when it contains a number.
await request({code:'en',text:'Try x = 0 first.',turn:'reply'})
assert.equal(results.length,40)
for(const {code,text,expected,extracted,answer,model,evidence} of results){
  if(extracted!==undefined){
    const out=await request({code,text,model:{answer:extracted},expectedBody:numberRequest(text,numberChoices(text))})
    assert.equal(out.answer,answer,text)
  }
  const classified=await request({code,text,answer,model:{label:model,quote:evidence},expectedBody:reasonRequest(answer,text)})
  assert.equal(classified.label,expected,text)
  if(expected!=='ask') assert(classified.quote && text.includes(classified.quote))
}
for(const {code,intent,heard} of commands){
  const out=await request({code,text:heard,turn:'confirm',previous:'8'})
  assert.equal(out.answer,'')
  assert.equal(confirmation(out.text,languages[code]),intent)
}
for(const code of Object.keys(languages)){
  const [, , yes,no]=languages[code]
  const replacement='0, 17'
  const corrected=await request({code,text:no+', '+replacement,turn:'confirm',previous:'9',
    model:{answer:replacement},expectedBody:numberRequest(replacement,numberChoices(replacement))})
  assert.equal(corrected.answer,replacement)
  for (const raw of [no,yes+'?',yes+' 17']){
    const out=await request({code,text:raw,turn:'confirm',previous:'9'})
    assert.equal(out.answer,'')
    assert.notEqual(confirmation(out.text,languages[code]),'yes')
  }
}
for(const model of [undefined,{answer:'?'},{answer:'4'},{answer:'7'},{answer:7}]){
  const text='0, 7'
  const result=await request({code:'te',text,turn:'retry',model,expectedBody:numberRequest(text,numberChoices(text))})
  assert.equal(result.answer,'')
}
for(const text of ['I wrote 8 and crossed it out.', 'I tried 5 and got 25.', '1/2', '3 or maybe 7']){
  const result=await request({code:'en',text})
  assert.equal(result.answer,'')
}
assert.deepEqual(numberChoices('−১২.৫, ૭'),['-12.5','7','-12.5, 7'])
console.log('PASS native service replay, quoted evidence, commands, replacements, abstentions and error handling')

