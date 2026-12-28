import assert from 'node:assert/strict'
import { turnEnd } from '../app/class/turn-end.ts'

function run(confirming, segments) {
  const gate = turnEnd(confirming)
  let elapsed = 0
  for (const [ms, rms] of segments) {
    for (let t = 0; t < ms; t += gate.sampleMs) {
      elapsed += gate.sampleMs
      if (gate.update(rms)) return elapsed
    }
  }
  return null
}
const word = [400, .035], rest = [3000, .001]
assert.equal(run(false, [[100, .05], rest]), null)
assert.equal(run(false, [word, rest]), 1900)
assert.equal(run(true, [[150, .025], rest]), 2350)
assert.equal(run(true, [word, [1850, 0], word, rest]), 4850)
assert.equal(run(false, [word, [1200, 0], word, rest]), 4200)
assert.equal(run(false, [word, [700, 0], word, rest]), 3000)
assert.equal(run(false, [word, [5000, .03]]), null)
console.log('PASS pause windows, brief noises, resumed speech, confirmation and continuous noise')
