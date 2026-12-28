import {strict as assert} from 'node:assert'
import {shouldClarify} from '../app/evidence.ts'
const cases=[
 ['I was going to divide but I changed my mind and factored instead.', 'divide',true],
 ['Divide करने वाला था, फिर factor किया, पता नहीं तीन ही क्यों लिखा।', 'divide',true],
 ['Divide karne wala tha, phir factor kiya...', 'divide',true],
 ['I divided x from both sides.', 'divide',false],
 ['Divide नहीं किया, factor किया।', 'divide',true],
 ['zero को answer नहीं माना।', 'reject',false],
 ['I checked that 3 squared was 9 so 3 works.', 'reject',true],
 ['I never found zero.', 'reject',true],
 ['I only wrote the positive one.', 'reject',false],
 ['Dono side se ek x hata diya, toh teen bacha.', 'divide',false],
 ['I did not divide. I factored and dropped zero.', 'reject',false]
]
for (const [input,label,expected] of cases) assert.equal(shouldClarify(input,label),expected,input)
console.log('Passed',cases.length,'abstention rule tests')

