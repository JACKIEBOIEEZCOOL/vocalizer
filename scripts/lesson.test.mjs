// Test the provider contract without a live key or network access.
import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from '../render/node_modules/esbuild/lib/main.js'

const js = await build({
  stdin: { contents: "export * from './app/replies'; export * from './app/api/classroom/assist'; export * from './app/api/classroom/translate'; export * from './app/api/classroom/author'; export * from './app/lesson'",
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
const { findRelated, compareGroups, rankReplies, translateReply, checkAnswer, generateLesson, classify } = await import('data:text/javascript;base64,' +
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
  reply.retry = JSON.stringify({question: plan.retry, language: 'Tamil'})
  assert.deepEqual(await generateLesson(question, 'ta'), plan)
  for (const nested of [{question}, {question: 16}, {language:'Tamil'}, {question: reply.retry}]) {
    reply.retry = JSON.stringify(nested)
    await assert.rejects(generateLesson(question, 'ta'))
  }
  reply.retry = '{1, 3, 5} has what median?'
  assert.equal((await generateLesson(question, 'ta')).retry, reply.retry)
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

test('Exact reuse preserves mathematical signs, exponents, group meaning and language preference', () => {
  const target = {title:'Perimeter',description:'Added the sides.',question:'Calculate A² − B.'}
  const row = { ...target, lang:'English', body:'Check units.' }
  const items = [
    { ...row, question:'Calculate A² + B.' }, { ...row, question:'Calculate A2 − B.' },
    { ...row, description:'Multiplied the sides.' }, { ...row, question:undefined },
    { ...row, title:'Area' }, row, { ...row, lang:'Telugu' },
  ]
  const results = rankReplies(items, target, ['Telugu'])
  assert.deepEqual(results.filter(r => r.exact).map(r => r.item.lang), ['Telugu','English'])
  assert.equal(results[0].item.lang,'Telugu')
})

test('Semantic search orders out-of-order vectors and rejects malformed batches', async t => {
  globalThis.allowCalls = true
  t.after(() => { delete globalThis.allowCalls })
  const vector = k => Array.from({length:768}, (_,i)=>Number(i === k))
  const target = {title:'Perimeter',question:'Square side 4',description:'Added the sides',body:'PRIVATE'}
  const docs = ['Multiplied','Boundary']
  const data = [{index:2,embedding:vector(1)}, {index:0,embedding:vector(1)}, {index:1,embedding:vector(0)}]
  let response = data
  const fetch = t.mock.method(globalThis,'fetch',async (url,options) => {
    assert.equal(url,'https://api.sarvam.ai/v2/embeddings')
    const {model,input} = JSON.parse(options.body)
    assert.equal(model,'embeddinggemma-2')
    assert.ok(input[0].startsWith('task: sentence similarity | query: '))
    assert.ok(!input.join(' ').includes('PRIVATE'))
    assert.equal(input[1],'task: sentence similarity | query: Multiplied')
    return Response.json({data:response})
  })
  assert.deepEqual(await findRelated(target,docs),[1,0])
  for (response of [[],[data[0],data[0],data[2]],[...data.slice(1),{index:2,embedding:vector(-1)}]])
    await assert.rejects(findRelated(target,docs))
  globalThis.allowCalls = false
  assert.equal(await findRelated(target,docs),null)
  assert.equal(fetch.mock.callCount(),4)
})

test('A generic reply matching both groups yields to a specific one in one batch', async t => {
  globalThis.allowCalls = true
  t.after(() => { delete globalThis.allowCalls })
  const target = {title:'A',description:'step',question:'problem'}
  const docs = ['generic','specific']
  const fetch = t.mock.method(globalThis,'fetch',async (_,options) => {
    const {input} = JSON.parse(options.body)
    assert.equal(input.length,4)
    assert(input.every(text=>text.startsWith('task: sentence similarity | query: ')))
    // Generic wins on raw cosine (.8 vs .75), but also matches the other group.
    const pairs=[[1,0],[0,1],[.8,.6],[.75,-Math.sqrt(1-.75**2)]]
    return Response.json({data:pairs.map((p,index)=>({index,embedding:p.concat(Array(766).fill(0))}))})
  })
  assert.deepEqual(await findRelated(target,docs,['other','other']),[1,0])
  assert.equal(fetch.mock.callCount(),1)
})

test('Prism compares teacher-defined choices without a key, alias, transcript metadata or retry', async t => {
  globalThis.allowCalls = true
  t.after(() => { delete globalThis.allowCalls })
  const lesson = {question:'Find the area.',answer:'81',retry:'PRIVATE',mistakes:[
    {title:'Perimeter',description:'Added sides',hint:'PRIVATE'}]}
  const work = {nickname:'PRIVATE',id:'PRIVATE',answer:'36',explanation:'I guessed.',
    turns:[{question:'Which step?',reply:'Added sides',anchor:'PRIVATE'},{question:'PRIVATE'}]}
  let evidence = {type:'noul',noul:0.8}
  let group = {type:'choice',choice:'ask',confidence:.3,probabilities:{ask:.65,'mistake-0':.35}}
  const fetch = t.mock.method(globalThis,'fetch',async (url, options) => {
    assert.equal(url,'https://api.sarvam.ai/v2/systemone')
    assert.ok(!/PRIVATE|81/.test(options.body))
    const {model,questions,state} = JSON.parse(options.body)
    assert.equal(model,'sarvam-prism')
    assert.deepEqual(Object.keys(questions.group.criteria),['mistake-0','ask'])
    assert.equal(state.conversation.length,1)
    assert.equal(questions.evidence.type,'noul')
    return Response.json({answers:{group,evidence}})
  })
  const scores = await compareGroups(lesson,work)
  assert.deepEqual(scores[0],{id:'ask', probability:.65})
  group = {...group,choice:'mistake-0',probabilities:{ask:.1,'mistake-0':.9}}
  evidence.noul = .5
  assert.deepEqual(await compareGroups(lesson,work),[])
  evidence.noul = .99
  assert.equal((await compareGroups(lesson,work))[0].id,'mistake-0')
  group = {...group,probabilities:{ask:.5,'mistake-0':.5}}
  assert.deepEqual(await compareGroups(lesson,work),[])
  evidence.noul = 2
  await assert.rejects(compareGroups(lesson,work))
  evidence.noul = .9
  group = {...group,probabilities:{ask:.2,bogus:.8}}
  await assert.rejects(compareGroups(lesson,work))
  globalThis.allowCalls = false
  assert.equal(await compareGroups(lesson,work),null)
  assert.equal(fetch.mock.callCount(),6)
})
