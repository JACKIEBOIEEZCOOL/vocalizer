import assert from 'node:assert/strict'
import { corrected, quotedAnswer } from '../app/class/voice.ts'

const cases = [
  ['Divide करने वाला था, फिर factor किया, पता नहीं तीन ही क्यों लिखा।', 'तीन ही क्यों लिखा।', '3'],
  ['I wrote seven for some reason.', 'seven for some reason.', '7'],
  ['I wrote zero and seven on the page.', 'seven on the page.', ''],
  ['I wrote seven plus x.', 'seven plus x.', ''],
  ['I wrote seven then erased it.', 'seven then erased it.', ''],
  ['I tried seven for some reason.', 'seven for some reason.', ''],
  ['No, I take my answer back.', 'KEEP', '', '9'],
  ['No, I was only planning to simplify.', 'KEEP', '', '5'],
  ['No, I used a graph but my answer is wrong.', 'KEEP', '', '6'],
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

