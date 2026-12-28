import assert from 'node:assert/strict'
import { corrected, quotedAnswer } from '../app/class/voice.ts'

const cases = [
  // Invalid, invented or partial quotes
  ['My answer is 31', '3', ''],
  ['My answer is 3.5', '3', ''],
  ['My answer is minus three', 'three', ''],
  ['My answer is minus three', 'minus three', '-3'],
  ['No, zero and three.', 'three', ''],
  ['No, zero and three.', 'zero and three', '0, 3'],
  ['No, -3.', '-3', '-3'],
  ['I wrote three.', '3', ''],
  ['I got 3 or maybe 4.', '4', ''],
  ['I got 3. I crossed it out.', '3', ''],
  ['I tried 3 and got 9.', '9', ''],
  ['I checked 3 and got 9, so my answer is 3.', 'answer is 3', '3'],
  ['3 डाला तो 9 equals 9 आया, इसलिए answer 3.', 'answer 3.', '3'],
  ['दोनों side से 1 X हटा दिया तो 3 बचा।', '3', '3'],
  ['मेरा जवाब आधा है।', 'आधा', '0.5'],
  ['शून्य और सात।', 'शून्य और सात।', '0, 7'],
  ['No, I have no answer.', 'KEEP', '', '3'],
  ['Nahi, I crossed it out.', 'KEEP', '', '3'],
  ['Nahi, I factored instead.', '3', '', '3'],
  ['Nahi, I factored instead.', 'KEEP', '3', '3'],
  ['No.', 'KEEP', '', '3'],
  ['I got 3.', '?', ''],
  ['I got 3.', '', ''],
]
for (const [text, quote, expected, previous] of cases)
  assert.equal(quotedAnswer(text, quote, previous), expected, text + ' / ' + quote)
assert.equal(corrected('No, -3.'), '-3.')
console.log(cases.length, 'quote checks plus signed correction passed')

