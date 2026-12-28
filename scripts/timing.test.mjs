import { strict as assert } from 'node:assert'
import { cueFor } from '../app/timing.ts'
const text = 'I got zero और three।'
const words = text.split(' ').map((text, i) => ({ text, start: i, end: i + 0.9 }))
const stamp = { text, words }
const quote = 'zero और three'
assert.deepEqual(cueFor(stamp, text, quote, 5), [2, 4.9])
assert.deepEqual(cueFor(stamp, text.replace('got', 'found'), quote, 5), [2, 4.9])
assert.equal(cueFor(stamp, text.replace('three', '3'), 'zero और 3', 5), undefined)
assert.equal(cueFor(stamp, text + ' ' + quote, quote, 5), undefined)
assert.equal(cueFor({ ...stamp, text: text + ' ' + quote }, text, quote, 5), undefined)
assert.equal(cueFor(stamp, text, 'zer', 5), undefined)
assert.equal(cueFor({ text }, text, quote, 5), undefined)
assert.equal(cueFor(stamp, text, quote, 3), undefined)
assert.equal(cueFor(stamp, text, '', 5), undefined)
console.log('Passed 9 timestamp matching checks')
