import assert from 'node:assert/strict'
import { spokenAnswer, heardNumbers, confirmation, corrected } from '../app/class/voice.ts'
const cases = [
  ['I got 3 because I rejected zero.', '3'],
  ['I got 3 by dividing both sides by x.', '3'],
  ['I divided by x and got three.', '3'],
  ['I had zero and three but I only wrote three.', '3'],
  ['शून्य और तीन मिले पर मैंने सिर्फ़ तीन लिखा।', '3'],
  ['दोनों side से 1 X हटा दिया तो 3 बचा।', '3'],
  ['I checked 3 and got 9, so my answer is 3.', '3'],
  ['3 डाला तो 9 equals 9 आया, इसलिए answer 3.', '3'],
  ['I got 3 because I also found zero.', ''],
  ['I got 3 but actually I kept zero.', ''],
  ['I got 3 or maybe 4.', ''],
  ['I got three because I cancelled x on both sides.', '3'],
  ['I divided by x, so I got 3.', '3'],
  ['My answer is three. I divided both sides by x.', '3'],
  ['3', '3'],
  ['x=3', '3'],
  ['X equals three.', '3'],
  ['x = 0 or x = 3.', '0, 3'],
  ['My answer is zero and three.', '0, 3'],
  ['The roots are zero, three.', '0, 3'],
  ['zero and seven.', '0, 7'],
  ['0, 7', '0, 7'],
  ['Y is minus seven.', '-7'],
  ['मेरा जवाब तीन है क्योंकि मैंने एक्स काटा।', '3'],
  ['जीरो और सात।', '0, 7'],
  ['ज़ीरो और सेवन।', '0, 7'],
  ['शून्य और ७', '0, 7'],
  ['teen aaya', '3'],
  ['I tried 3.', ''],
  ['x² = 3x.', ''],
  ['3x', ''],
  ['I got 3, but zero too.', ''],
  ['x equals zero bhi aata hai, par maine sirf positive wala likha.', ''],
  ['My answer is three plus four.', ''],
  ['I got 3 or maybe zero', ''],
  ['Answer 3, actually, answer 0.', ''],
  ['0.5 or -12', '0.5, -12'],
  ['I got three. I also found zero later.', ''],
  ['I tested 3 and 9 equals 9.', ''],
  ['I got three. No, I changed my mind.', ''],
  ['three over four', ''],
  ['I divided both sides by x.', ''],
  ['I did not get seven.', ''],
]
for (const [example, expected] of cases) assert.equal(spokenAnswer(example), expected, example)
assert.deepEqual(heardNumbers('zero aur 3. Zero?'), ['0', '3'])
for (const text of ['haan', 'हाँ।', 'हां जी', 'yes', 'Yes, send it!'])
  assert.equal(confirmation(text), 'yes', text)
for (const text of ['nahi', 'Nahi, maine factor kiya', 'नहीं।', 'No, I tried 3.'])
  assert.equal(confirmation(text), 'no', text)
for (const text of [
  'haan?',
  'ha',
  'ji',
  'ha ha',
  'yes but no',
  'not yes',
  'Yes, I actually used another method',
  'I got 3',
  '',
])
  assert.equal(confirmation(text), 'unclear', text)
assert.equal(corrected('नहीं, मैंने तीन चुना।'), 'मैंने तीन चुना।')
console.log(cases.length + ' spoken answer examples plus confirmations and corrections passed')
