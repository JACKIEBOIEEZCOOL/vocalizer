// 30 number selections, 40 diagnoses and 15 two-request voice checks.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { codes, provider, confirmations, folder } from './native-live.mjs'
import { languages } from '../app/voice-locales.ts'
import { confirmation } from '../app/class/voice.ts'
import { shouldClarify } from '../app/evidence.ts'
import { numberChoices, numberRequest, readSelection } from '../app/api/sarvam/numbers.ts'
import { readReason, reasonRequest } from '../app/api/sarvam/reason.ts'

const read = name => fs.readFileSync(new URL(name,import.meta.url),'utf8').trim()
const audio = Object.fromEntries(read('native-reasoning-cases.jsonl').split('\n').map(JSON.parse).map(r=>[r.code,r.original.text]))
audio.hi='मेरा जवाब 3 है। मैंने दोनों तरफ से X काट दिया।'
const cases=JSON.parse(read('native-cases.json'))
const results=[]
const commands = await confirmations()
for (const row of commands) row.result = confirmation(row.heard, languages[row.code])
for (const code of codes) {
  const samples = {divide:audio[code],...cases[code]}
  for (const [expected,text] of Object.entries(samples)) {
    const id = code+'-'+expected
    const answer = expected==='correct'?'0, 3':'3'
    const row = {code,expected,text,answer}
    if (expected!=='correct' && expected!=='ask') {
      const options=numberChoices(text)
      assert(options.length)
      row.extracted = readSelection(await provider(id+'-answer',numberRequest(text,options)),options)
    }
    // Always supply the same reference answer for the three misconceptions to
    // isolate reasoning even when extraction abstains. Score the pair separately.
    const raw=await provider(id+'-reason',reasonRequest(answer,text))
    row.model=JSON.parse(raw).label
    const {label,quote} = readReason(text,raw)
    row.routed=shouldClarify(text,label)?'ask':label
    row.evidence=quote
    results.push(row)
  }
}
const misses=results.filter(r=>r.routed!==r.expected || ('extracted' in r && r.extracted!==r.answer))
const errors=commands.filter(r=>r.result!==r.intent)
for(const r of misses) console.log(r.code,r.expected,'number:',JSON.stringify(r.extracted),'model:',r.model,'route:',r.routed,r.evidence)
const main=results.filter(r=>'extracted' in r)
console.log('commands',commands.length-errors.length,'/',commands.length,'extracted',main.filter(r=>r.extracted===r.answer).length,'/',main.length,'routed',results.filter(r=>r.routed===r.expected).length,'/',results.length,'both',main.filter(r=>r.extracted===r.answer&&r.routed===r.expected).length,'/',main.length)
console.log('requests',fs.readFileSync(folder+'/requests.txt','utf8').trim().split('\n').length)
fs.writeFileSync(folder+'/report.json',JSON.stringify({results,commands},null,2))

