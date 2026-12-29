import test from 'node:test'
import assert from 'node:assert/strict'
import { readProbe, readHistory } from '../app/api/sarvam/probe.ts'
import { reasonRequest } from '../app/api/sarvam/reason.ts'

const problem = 'Find all real solutions to x² = 3x.'
const explanation = 'I got 3 after simplifying.'
const ask = {label:'ask',anchor:'simplifying',followup:'What changed when you simplified?',language:'en'}
const read = (delta={}, history=[]) => readProbe({...ask,...delta},problem,'3',explanation,history,'en')

test('Only a grounded, single question can reach the learner', () => {
  assert.equal(read().question,ask.followup)
  for(const delta of [
    {label:'divide'}, {anchor:'cancelled'}, {anchor:' '}, {language:'ta'},
    {followup:'Is it 0?'}, {followup:'What? Why?'}, {followup:' https://injected.example?'},
    {followup:'Why?\nPlease share your number'}, {followup:'What is '+'x'.repeat(180)+'?'},
    {followup:problem+'?'}, {followup:{}}, {followup:'Solved.'}
  ]) assert.equal(read(delta), undefined)
})

test('Only the latest learner reply can ground the next question and two is the ceiling', () => {
  const previous = [{...read(),reply:'I rearranged terms.'}]
  assert.equal(read({},previous),undefined)
  assert.equal(read({anchor:'terms'},previous),undefined)
  const next = read({anchor:'terms',followup:'Which terms did you move?'},previous)
  assert.ok(next)
  const history = [...previous,{...next,reply:'I moved x.'}]
  assert.equal(read({anchor:'moved',followup:'Where did you move x?'}, history),undefined)
  const body = reasonRequest('3',explanation,history,'te')
  const input = JSON.parse(body.messages[1].content)
  assert.equal(input.mayAsk,false)
  assert.equal(input.language,'Telugu')
  assert.deepEqual(input.conversation,history.map(({question,reply})=>({question,reply})))
  assert.equal(readHistory(history).length,2)
  for(const invalid of [[...history,...history],[{question:'What?',reply:'',language:'te'}],null, 'text'])
    assert.equal(readHistory(invalid),undefined)
})
