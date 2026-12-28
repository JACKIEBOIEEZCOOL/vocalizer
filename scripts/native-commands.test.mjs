import assert from 'node:assert/strict'
import { languages } from '../app/voice-locales.ts'
import { confirmation, corrected } from '../app/class/voice.ts'
for (const words of Object.values(languages)) {
  const [,name,yes,no] = words
  assert.equal(confirmation(yes.normalize('NFD')+'।', words),'yes',name)
  assert.equal(confirmation(no+'.', words),'no',name)
  assert.equal(corrected(no+'.', words),'',name)
  assert.equal(corrected(no+', -14.5', words),'-14.5',name)
  for (const raw of [yes+'?', yes+' '+no, yes+', 9', yes+' but', '', no+' '+yes])
    assert.notEqual(confirmation(raw,words),'yes',raw)
}
console.log('Prompted yes/no, clarifications and corrections checked in',Object.keys(languages).length,'locales')

