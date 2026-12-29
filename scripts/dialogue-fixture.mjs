// Offline API stand-in for dialogue_browser_test.py. Never used in production.
import worker from '../cloudflare/worker'

function fixture({ explanation, conversation, mayAsk, language }) {
  const latest = conversation.at(-1)?.reply ?? explanation
  const ask = (anchor, followup) => ({ label:'ask', anchor, followup, language:'en', quote:'' })
  if (latest === 'Provider fails') throw Error('Simulated failure')
  if (latest === 'I added the four sides.') {
    if (!conversation.length) throw Error('Missing history')
    return {label:'mistake-0',quote:'added the four sides'}
  }
  if (latest === 'I divided both sides by x.' && conversation.length === 2 && !mayAsk)
    return {label:'divide',quote:'divided both sides by x'}
  if (latest === 'I remember the sides.') return ask('the sides','How did you combine the side lengths?')
  if (latest === 'I simplified.') return ask('simplified','Which operation did you use to simplify?')
  if (latest === 'I just got 3.') return ask('got 3','Which step gave you 3?')
  if (latest === 'I cannot recall.') return ask('cannot recall','Which part can you remember?')
  if (latest === 'Bad quote') return ask('invented anchor','What did you calculate?')
  if (latest === 'Wait for teacher') return {label:'checked',quote:'Wait for teacher'}
  if (language === 'Telugu') return {...ask('వైపులు','ఆ వైపులను ఎలా ఉపయోగించారు?'),language:'te'}
  throw Error('Unexpected input in offline test')
}
export default {
  async fetch(request, env) {
    if (env.SARVAM_API_KEY !== 'fixture') return new Response(null,{status:403})
    if (new URL(request.url).pathname === '/healthz' && request.headers.get('x-offline-test')) return new Response(null, {status:204})
    globalThis.fetch = async (url, init) => {
      if (!url.endsWith('/v2/chat/completions')) throw Error('Unexpected provider call')
      const data = JSON.parse(init.body)
      const input = JSON.parse(data.messages[1].content)
      if (input.conversation.at(-1)?.reply === 'Wait for teacher')
        await new Promise(resolve => setTimeout(resolve,1500))
      const result = fixture(input)
      return Response.json({choices:[{message:{content:JSON.stringify(result)}}]})
    }
    return worker.fetch(request,env)
  },
}
