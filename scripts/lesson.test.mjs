// Test the provider contract without a live key or network access.
import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from '../render/node_modules/esbuild/lib/main.js'

const js = await build({
  stdin: { contents: "export * from './app/api/classroom/translate'; export * from './app/api/classroom/author'; export * from './app/lesson'",
    resolveDir: process.cwd(), loader: 'ts' },
  bundle:true, write:false, platform:'node', format:'esm',
  plugins:[{ name:'test-db', setup(b) {
    b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'mock'}))
    b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`
      export const env = { SARVAM_API_KEY:'fixture', DB: {
        prepare(){return {bind(){return {first:async()=>globalThis.allowCalls}}}}
      }}
    `}))
  }}],
})
const { translateReply, checkAnswer, generateLesson, classify } = await import('data:text/javascript;base64,' +
  Buffer.from(js.outputFiles[0].contents).toString('base64'))

test('Numeric keys compare exact sets, signs, decimal fractions and scripts', () => {
  for (const [input, key, expected] of [
    ['-.5', '-1/2', 'yes'], ['+0.30, −१, 3/10', '-1, .3', 'yes'],
    ['2/6','0.33333333','wrong'], ['3','3, 4','more'], ['1/0','0','format'],
    ['1 + 3','4','format'], ['2,','2','format'], ['9007199254740993','9007199254740992','wrong'],
  ]) assert.equal(checkAnswer(input, key), expected)
})

test('A reviewed lesson drives classification, with evidence and quota checks', async t => {
  globalThis.allowCalls = true
  t.after(() => { delete globalThis.allowCalls })
  const question = 'Find the area of a square of side 9.'
  let reply = { answer:'81', retry:'Area of a square of side 4?', retryAnswer:'16',
    mistakes:[{title:'Perimeter', description:'Adds all four sides.', hint:'Which measure covers the inside?'}] }
  let sent, count = 0
  t.mock.method(globalThis,'fetch',async (url, options) => {
    count++
    assert.equal(url, 'https://api.sarvam.ai/v2/chat/completions')
    sent = JSON.parse(options.body)
    return Response.json({choices:[{message:{content:JSON.stringify(reply)}}]})
  })
  const plan = await generateLesson(question, 'ta')
  assert.equal(plan.question, question)
  assert.equal(plan.retry, reply.retry)
  assert.deepEqual(JSON.parse(sent.messages[1].content), { question, language:'Tamil' })
  assert.equal(sent.response_format.json_schema.name, 'lesson')
  reply = {label:'mistake-0',quote:'added all the sides'}
  const steps = 'I added all the sides.'
  assert.equal((await classify(plan,'36',steps)).bucket,'mistake-0')
  assert.deepEqual(sent.response_format.json_schema.schema.properties.label.enum,['mistake-0','ask','correct'])
  assert.equal(JSON.parse(sent.messages[1].content).groups[0].title,'Perimeter')
  assert.ok(!sent.messages[1].content.includes(plan.retry))
  for (const example of [
    {label:'divide',quote:steps}, {label:'mistake-0',quote:'invented'},
    {label:'correct',quote:steps}, {label:'ask',quote:steps},
  ]) {
    reply = example
    assert.deepEqual(await classify(plan,'36',steps),{method:'Sarvam',bucket:'ask',quote:''})
  }
  reply = {label:'mistake-0',quote:steps}
  assert.equal((await classify(plan,'81',steps)).bucket,'ask')
  reply = {...plan, retryAnswer:'81'}
  await assert.rejects(generateLesson(question,'en'), /different answer/)
  globalThis.allowCalls = false
  const previous = count
  assert.equal(await generateLesson(question,'en'),null)
  await assert.rejects(classify(plan,'36',steps), /unavailable|No analysis/)
  assert.equal(count, previous)
})

test('Translation uses the shared quota, sends only the hint and rejects changed notation', async t => {
  globalThis.allowCalls = true
  t.after(() => { delete globalThis.allowCalls })
  let response = 'x = 0 అయితే ఏమవుతుంది?'
  const input = 'What if x = 0?'
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.sarvam.ai/translate')
    assert.equal(options.headers['api-subscription-key'], 'fixture')
    assert.deepEqual(JSON.parse(options.body), {
      input, model: 'sarvam-translate:v1', source_language_code: 'en-IN',
      target_language_code: 'te-IN', numerals_format: 'international',
    })
    return Response.json({ translated_text: response })
  })
  assert.equal(await translateReply(input,'en','te'), response)
  for (response of ['1 = 0', 'x > 0', 'x = 9', input, null, '', 'x = 0' + 'a'.repeat(1000)])
    await assert.rejects(translateReply(input,'en','te'), /Check translation/)
  globalThis.allowCalls = false
  assert.equal(await translateReply(input,'en','te'), null)
  assert.equal(mock.mock.callCount(), 8)
})
