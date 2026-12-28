// Conservative abstention only. Never use these expressions to infer an alternative mistake.
const change = /\b(?:i |we )?(?:was|were) (?:about|going|planning) to\b|\b(?:considered|planned to|thought (?:of|about)|almost|instead|changed my mind|decided against|abandoned|did not|didn['’]t|never|would have|wasn['’]t sure|can['’]t remember|(?:do not|don['’]t) (?:know|remember) why)\b/i
const hindiChange = /(?:करने|करना|करूँ|करूंगा|हटाने|काटने|विभाजित करने)\s*(?:ही\s*)?(?:वाला|वाली|वाले|चाहता|चाहती|था|थी)|(?:सोचा|इरादा|बदल दिया|बदल दी|की जगह|पता नहीं|याद नहीं)|\b(?:karne|karna|hatane|kaatne)\s+(?:hi\s+)?(?:waala|wala|wale|waali|wali|tha|thi)|\b(?:socha|pata nahi|yaad nahi|ki jagah)\b/i
const denied = /(?:divide|cancel|कैंसल|डिवाइड|भाग|हटाया|काटा).{0,22}?(?:नहीं|नही|nahi|nahin|nhi|mat kiya)|(?:नहीं|नही|nahi|nahin|nhi).{0,13}?(?:divide|cancel|कैंसल|डिवाइड|भाग|हटाया|काटा)/i
export function shouldClarify(text:string,label:string){
  const s=text.normalize('NFC').replace(/\s+/g,' ')
  // A claim about substitution needs evidence of a calculation beyond
  // repeating the same answer. Otherwise ask for the missing step.
  if (label === 'checked') {
    const values = s.match(/[-−]?\p{Nd}+(?:\.\p{Nd}+)?/gu) ?? []
    return new Set(values).size < 2
  }
  if(label!=='divide'&&label!=='reject')return false
  if(label==='divide'&&(change.test(s)||hindiChange.test(s)||denied.test(s)))return true
  if(label==='reject'){
    // Checking just one value isn't evidence that another was deliberately excluded.
    if(!/(?:\bzero\b|\b0\b|\bpositive\b|\bshunya\b|शून्य|ज़ीरो|जीरो|०|सकारात्मक)/i.test(s))return true
    if(/(?:never|didn['’]t|did not)\s+(?:(?:find|found|saw|see|obtain(?:ed)?|reject(?:ed)?|get|got|exclude(?:d)?|discard(?:ed)?|drop(?:ped)?)\s+(?:the\s+)?(?:zero|0))/i.test(s))return true
  }
  return false
}

