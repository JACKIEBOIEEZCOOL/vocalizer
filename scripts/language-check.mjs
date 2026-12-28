// Synthetic samples only. One TTS, one STT and one extraction per language.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { extractionRequest } from '../app/api/sarvam/extraction-request.ts'
import { quotedAnswer } from '../app/class/voice.ts'
const samples = {
  hi:'मेरा जवाब तीन है। मैंने दोनों तरफ़ से एक्स काट दिया।',
  te:'నా సమాధానం మూడు. నేను రెండు వైపులా ఎక్స్‌ను తీసేశాను.',
  ta:'என் பதில் மூன்று. இரண்டு பக்கங்களிலும் எக்ஸை நீக்கினேன்.',
  kn:'ನನ್ನ ಉತ್ತರ ಮೂರು. ನಾನು ಎರಡೂ ಕಡೆ ಎಕ್ಸ್ ತೆಗೆದುಹಾಕಿದೆ.',
  ml:'എന്റെ ഉത്തരം മൂന്ന് ആണ്. ഞാൻ ഇരുവശത്തും എക്സ് ഒഴിവാക്കി.',
  bn:'আমার উত্তর তিন। আমি দুই দিক থেকে এক্স কেটে দিয়েছি।',
  mr:'माझं उत्तर तीन आहे. मी दोन्ही बाजूंनी एक्स काढून टाकला.',
  gu:'મારો જવાબ ત્રણ છે. મેં બંને બાજુથી એક્સ કાઢી નાખ્યો.',
  pa:'ਮੇਰਾ ਜਵਾਬ ਤਿੰਨ ਹੈ। ਮੈਂ ਦੋਵੇਂ ਪਾਸਿਆਂ ਤੋਂ ਐਕਸ ਕੱਟ ਦਿੱਤਾ।',
  od:'ମୋର ଉତ୍ତର ତିନି। ମୁଁ ଉଭୟ ପଟରୁ ଏକ୍ସ କାଟି ଦେଲି।',
}
const file=process.argv[2]
const live=process.argv[3]==='--live'
async function request(endpoint, data) {
  const form=data instanceof FormData
  const res=await fetch('https://api.sarvam.ai/'+endpoint,{
    method:'POST',redirect:'manual',signal:AbortSignal.timeout(24000),
    headers:{'api-subscription-key': process.env.SARVAM_API_KEY,...(form?{}:{'Content-Type':'application/json'})},
    body:form?data:JSON.stringify(data),
  })
  if(!res.ok)throw Error(endpoint+' HTTP '+res.status)
  return res.json()
}
if(live){
  assert(process.env.SARVAM_API_KEY && file.startsWith('outputs/') && !file.includes('..'))
  fs.mkdirSync('outputs',{recursive:true})
  fs.writeFileSync(file,'',{flag:'wx'})
  const selected = process.argv.slice(4)
  for(const [code,text] of Object.entries(samples)){
    if(selected.length && !selected.includes(code))continue
    const language_code=code+'-IN'
    const row={code}
    try {
      const saved='outputs/fixture-'+code+'.wav'
      let audio
      if (fs.existsSync(saved)) audio=fs.readFileSync(saved)
      else {
        const tts=await request('text-to-speech',{model:'bulbul:v3',speaker:'ritu',language_code,text,output_audio_codec:'wav'})
        audio=Buffer.from(tts.audios[0],'base64')
        fs.writeFileSync(saved,audio)
      }
      assert(audio.length>6400 && audio.subarray(0,4).toString()==='RIFF')
      const form=new FormData()
      form.append('file',new Blob([audio],{type:'audio/wav'}),'test.wav')
      form.append('model','saaras:v4')
      form.append('language_code',code==='hi'?'unknown':language_code)
      form.append('mode',code==='hi'?'codemix':'translate')
      if(code==='hi')form.append('timestamp_granularity','word')
      row.text=(await request('speech-to-text',form)).transcript.trim()
      row.quote=(await request('v2/chat/completions',extractionRequest(row.text,'',false))).choices[0].message.content.trim()
    }catch(e){row.error=e.message}
    fs.appendFileSync(file,JSON.stringify(row)+'\n')
  }
}
const rows=fs.readFileSync(file,'utf8').trim().split('\n').map(JSON.parse)
let pass=0
for (const r of rows) {
  const result=r.error?'':quotedAnswer(r.text,r.quote)
  if(result==='3')pass++
  console.log(r.code,r.error || r.text,r.quote,result)
}
console.log(pass,'of',rows.length,'tested')
if(pass!==rows.length)process.exitCode=1
