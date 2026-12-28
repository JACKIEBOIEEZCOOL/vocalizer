# Original speech transcripts versus English translation

**Keep the original transcript for reasoning in the next prototype.** Switching the entire voice flow to original transcripts would break some numeric answers and spoken confirmations. The live classroom has not changed in this experiment.

## Matched results

Each recording gives the same answer (3) for the same reason (cancelling x). An always-divide classifier would also score 9/9 on labels. The useful comparison is whether the transcript preserves the operation, the model quotes it and the app can extract the answer.

| Check | Original language | Translated to English |
|---|---:|---:|
| Expected cancellation label with the answer supplied | 9/9 | 8/9 |
| Cancellation label passes exact quote and contradiction checks | 9/9 | 8/9 |
| Student answer recovered by the current extraction pipeline | 7/9 | 9/9 |
| Both answer and cancellation diagnosis available on replay | 7/9 | 8/9 |

### What happened

- **Marathi.** The original transcript said “मी दोन्ही बाजूंनी x काढून टाकला.” The translation said “I removed one from both sides.” Sarvam chose `divide` for the original and `ask` for the translation. Asking for clarification was reasonable given the changed text. This comparison cannot isolate what happened inside speech recognition versus translation.
- **Tamil.** The extractor quoted the answer and the next sentence. “2” refers to both sides of the equation. The current verifier did not accept that whole phrase as the answer.
- **Gujarati.** The selected answer was an entire Gujarati sentence including 3. The verifier accepts the digit in isolation but could not parse the sentence.
- **Confirmation.** In a separate offline test, the existing parser returned `unclear` for all 18 literal yes/no words displayed in these nine languages. This checks strings only. The deployed app currently translates them, and we did not test spoken confirmations here.

## Evidence

Each original-language diagnosis was `divide`. The quotes below are exact substrings. The last column comes from a separate extraction call.

| Language | Reasoning quote in the original | Label on English translation | Original answer quote |
|---|---|---|---|
| Telugu | నేను రెండు వైపుల X-ను తీసేశాను | divide | 3. |
| Tamil | 2 பக்கங்களும் X-ஐ நீக்கினேன் | divide | 3. 2 பக்கங்களும் X-ஐ நீக்கினேன். |
| Kannada | ಎರಡೂ ಕಡೆ X ತೆಗೆದು ಹಾಕಿದೆ | divide | 3 |
| Malayalam | ഇരുവശത്തും X ഒഴിവാക്കി | divide | 3 |
| Bengali | আমি 2 দিক থেকে X কেটে দিয়েছি | divide | 3। |
| Marathi | मी दोन्ही बाजूंनी x काढून टाकला | ask | 3 |
| Gujarati | મેં બંને બાજુથી X કાઢી નાખ્યો | divide | મારો જવાબ 3 છે. |
| Punjabi | ਮੈਂ ਦੋਵੇਂ ਪਾਸਿਆਂ ਤੋਂ X ਕੱਟ ਦਿੱਤਾ | divide | 3 |
| Odia | ଉଭୟ ପଟରୁ x କାଟିଦେଲି | divide | 3 |

## Method

- Used the nine existing synthetic Bulbul recordings from [the language check](language-check.mjs) for the languages the app translates. The [previous English transcripts and extraction quotes](voice-results.md) came from those same recordings. Hindi already uses codemix.
- Made 36 new requests. Per clip, we ran Saaras v4 in `codemix` mode, two Sarvam 105B classifications (alternating order) and the current extract-answer request on the original transcript. Codemix can normalize digits and symbols. It preserves the language, not every spoken word.
- Used one classification prompt for both arms, removing the Hindi/English restriction from the prompt at `5446ac8`. Both arms received the same numeric answer. The separate extraction call did not receive the answer. No model saw the expected category or synthesis script.
- Checked the supplied quotes with the app’s exact substring rule and `shouldClarify`. The combined score is offline replay. A blank result would stop the automated classroom flow before classification.
- Run `node scripts/native-reasoning.mjs` for an offline replay of the synthetic fixtures with Node 24. Fresh calls require a new output file, local WAVs and cached English results, a server-side key and the explicit `--live` flag. The replay has no effect on the deployed app.

## Decision

Use original-language evidence for diagnosis. First test varied numbers, negation, rejection of zero, substitution, uncertain methods and native confirmations before switching the live flow. This sample cannot estimate accuracy for new speakers or tell us how well the model separates different mistakes.
