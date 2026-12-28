# Voice language checks

We tested a single synthetic answer in each language. Every sample said the answer was three and described cancelling x on both sides. Bulbul v3 generated the voice, Saaras v4 processed the recording and Sarvam 105B selected a quote. The server converted every selected quote to 3.

| Speech | Text supplied to extraction | Selected phrase |
|---|---|---|
| Hindi | मेरा जवाब 3 है। मैंने दोनों तरफ से X काट दिया। | 3 |
| Telugu | My answer is three. I removed the X's on both sides. | three |
| Tamil | My answer is three. I removed X from both sides. | three |
| Kannada | My answer is three. I removed X from both sides. | three |
| Malayalam | My answer is three. I removed X from both sides. | three |
| Bengali | My answer is three. I have cut X from both sides. | three |
| Marathi | My answer is three. I removed one from both sides. | three. |
| Gujarati | My answer is three. I removed the X from both sides. | three |
| Punjabi | My answer is three. I cut X from both sides. | three |
| Odia | My answer is three, I cancelled out X from both sides. | three |

**Meaning changed in Marathi.** The recording script used x, but the translated transcript said “one”. A correct number can still produce a wrong diagnosis. The student should review the translation and the teacher can replay the original audio on an initial voice submission.

In the first run the nine translation requests returned HTTP 400 with word timestamps. After removing timestamps, all nine returned English text. Hindi used codemix. These measurements cover a single statement per language. Natural speakers, short yes/no turns, synthesized question pronunciation, and reasoning accuracy across languages remain unverified. The mobile browser test uses fixtures for these interactions.

Run `node scripts/language-check.mjs outputs/new-run.jsonl --live` with the server key available as SARVAM_API_KEY. This uses up to 30 requests. The runner reuses synthetic WAVs from the ignored outputs directory if present. Omit `--live` to score saved results without provider calls.

## Extraction follow-up

The original quote approach scored 17/20. The trial-value guard improved replay to 18/20. Two cases still failed.

- Case 5 returned “तीन ही क्यों लिखा।” The converter failed on the surrounding words. The narrower fallback can accept a single numeric prefix of a verbatim final quote in a written-answer statement. It rejects multiple numbers and many conflicting cues. This is a heuristic.
- Case 19 returned a previous answer that was absent from the correction. The new request hides the numeric value when the correction contains no new number. The live response was KEEP. That signal alone is unreliable and also appeared on withdrawals. The existing method check and fresh confirmation remain required. Unrecognized methods stay blank.

Replaying the baseline results for ordinary turns and the new results for the three numberless corrections matched all 20 labels. This uses two runs on the same development cases. It is not an independent accuracy estimate. The two experimental replacements that changed the prompt on every turn were rejected because they missed explicit values.
