// Offline replay. Use raw responses captured on the original arm D and on
// the masked correction trial. Only use samples matching the actual request.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { extractionRequest } from '../app/api/sarvam/extraction-request.ts'
import { heardNumbers, quotedAnswer } from '../app/class/voice.ts'
const cases=JSON.parse(fs.readFileSync(new URL('extraction-cases.json',import.meta.url)))
const read=path=>fs.readFileSync(path,'utf8').trim().split('\n').map(JSON.parse)
const original=read(process.argv[2]).filter(r=>r.arm==='D')
const masked=read(process.argv[3])
for (const {id,text,previous,expected} of cases){
  const noNewNumber=!heardNumbers(text).length
  const body=extractionRequest(text,previous,noNewNumber)
  const data=JSON.parse(body.messages[1].content)
  if(previous && noNewNumber)assert.deepEqual(data,{hasPrevious:true,transcript:text})
  const {raw}=(data.hasPrevious?masked:original).find(r=>r.id===id)
  assert.equal(quotedAnswer(text,raw,previous),expected,'case '+id)
}
console.log(cases.length,'matched, using cached model outputs, not a fresh run')
