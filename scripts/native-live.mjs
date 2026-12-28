// Fixed plan per output directory. Each attempt is logged BEFORE fetch. No automatic retries.
// The caller supplies only synthetic speech and synthetic classroom transcripts.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { languages, languageCodes } from '../app/voice-locales.ts'
export const codes = languageCodes.filter(c => c !== 'en')
export const folder = process.argv[2]
export const live = process.argv[3] === '--live'
assert(/^outputs\/[\w-]+$/.test(folder))
export async function provider(id, data) {
  assert(/^[a-z]+-[a-z]+-[a-z]+$/.test(id))
  const path = folder+'/'+id+'.json'
  if (fs.existsSync(path)) return JSON.parse(fs.readFileSync(path,'utf8'))
  assert(live && process.env.SARVAM_API_KEY, 'Missing cached response for '+id)
  fs.mkdirSync(folder,{recursive:true})
  const ledger = folder+'/requests.txt'
  const used = fs.existsSync(ledger) ? fs.readFileSync(ledger,'utf8').trim().split('\n') : []
  assert(!used.includes(id) && used.length < 100, 'Budget full or attempt already recorded for '+id)
  fs.appendFileSync(ledger,id+'\n')
  const stt = data instanceof FormData
  const endpoint = stt ? 'speech-to-text' : data.model==='bulbul:v3' ? 'text-to-speech' : 'v2/chat/completions'
  const r = await fetch('https://api.sarvam.ai/'+endpoint,{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(30000),
    headers:{'api-subscription-key':process.env.SARVAM_API_KEY,...(stt?{}:{'Content-Type':'application/json'})},
    body:stt?data:JSON.stringify(data)
  })
  assert(r.ok,id+' HTTP '+r.status)
  const payload=await r.json()
  const value=stt ? payload.transcript.trim() : payload.audios?.[0] ?? payload.choices[0].message.content.trim()
  fs.writeFileSync(path,JSON.stringify(value))
  return value
}
export async function confirmations() {
  const results=[]
  for(const [i,code] of codes.entries()){
    for(const intent of i%2===0 ? ['yes','no'] : ['yes']){
      const id=code+'-'+intent
      const text=languages[code][intent==='yes'?2:3]
      const language_code=code+'-IN'
      const wav=await provider(id+'-tts',{model:'bulbul:v3',speaker:'ritu',language_code,text:text+'.',output_audio_codec:'wav'})
      const form=new FormData()
      form.append('file',new Blob([Buffer.from(wav,'base64')],{type:'audio/wav'}),'answer.wav')
      form.append('language_code',language_code)
      form.append('mode','codemix')
      form.append('model','saaras:v4')
      form.append('timestamp_granularity','word')
      const heard=await provider(id+'-stt',form)
      results.push({code,intent,text,heard})
      console.log(code,intent,text,heard)
    }
  }
  return results
}
if (process.argv[4]==='commands') await confirmations()

