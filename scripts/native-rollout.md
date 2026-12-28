# Native-language rollout

## What changed

Saaras v4 transcribes in codemix mode. The student, teacher and classifier see the same original-language transcript. A transcript can still contain normalized digits or Latin mathematical symbols. There is no English translation step.

For digit-bearing speech the server builds possible answers from the signed numbers in the transcript, including lists of values. It asks Sarvam 105B to choose one of these options or abstain. The extraction request contains no solution key. A model can still choose the wrong option. The student must confirm the result. If the output is missing, invalid or unsupported, the student can review the transcript. The earlier quote converter remains for numbers spoken as words, with more limited language coverage.

Confirmation uses the same localized yes and no words as the voice prompts. The affirmative must stand alone. An initial negative can introduce a replacement, which needs fresh confirmation. Existing Hindi and English aliases remain supported.

## 100 live Sarvam requests

| Test | Inputs | Result |
|---|---|---|
| Extract the written answer | 30 native transcripts and written examples | 30 selected the expected value |
| Distinguish three mistakes | Same 30 explanations, numerical answer supplied separately | 30 correct diagnoses with verbatim evidence |
| Correct reasoning | 5 written examples | 5 correct |
| Insufficient reasoning | 5 written examples | 3 correct before local checks |
| Spoken confirmation | 10 affirmative and 5 negative synthetic clips | 15 correct, using 15 Bulbul and 15 Saaras calls |

The cancellation transcripts came from the earlier synthetic speech test. The other reasoning examples were written in the original languages. The experiment used a fresh extraction and a separate diagnosis request on each misconception. A diagnosis used the reference numerical answer so a failed extraction could not mask a classification result. Each control got one diagnosis request. These are separate checks, not 40 live classroom sessions.

| Language | Cancelled x | Rejected zero | Only checked one value | Control, raw model | Live spoken commands |
|---|---|---|---|---|---|
| Hindi | Pass | Pass | Pass | Unclear, pass | Yes and no |
| Telugu | Pass | Pass | Pass | Correct, pass | Yes |
| Tamil | Pass | Pass | Pass | Unclear, pass | Yes and no |
| Kannada | Pass | Pass | Pass | Correct, pass | Yes |
| Malayalam | Pass | Pass | Pass | Unclear, marked checked | Yes and no |
| Bengali | Pass | Pass | Pass | Correct, pass | Yes |
| Marathi | Pass | Pass | Pass | Unclear, marked checked | Yes and no |
| Gujarati | Pass | Pass | Pass | Correct, pass | Yes |
| Punjabi | Pass | Pass | Pass | Unclear, pass | Yes and no |
| Odia | Pass | Pass | Pass | Correct, pass | Yes |

## Interpretation

The model classified 38 of 40 explanations correctly. Two students said they could not remember how they arrived at the answer. The model attributed a substitution check to both. After inspecting these failures, we required evidence of more than one distinct numeric literal to route a substitution claim automatically. Replaying the same outputs routed 40 of 40 correctly. This conservative check can send genuine checks expressed only in words to clarification. More numbers do not prove a substitution occurred.

Every misconception used the answer 3 to isolate reasoning. An extractor that always returns 3 would also pass this set. Local tests cover other numbers, multiple roots, rejected output, retries, corrections and failures. They do not establish general live accuracy. Natural speech, noisy microphones, other final values, paraphrases and multi-turn code switching need independent evaluation.

## Reproduction

- [Recorded synthetic results](native-results.json) contain the transcripts, selected values, original model labels, evidence and final routing. The 15 confirmation transcripts are included.
- Run `node scripts/native-service.test.mjs` with the Render dependencies installed. It replays the recorded fields through the Worker service using an offline provider stub. Run `node scripts/native-commands.test.mjs` to check literal affirmative, negative and qualified replies in each locale.
- [Test plan](native-rollout.mjs) and [native-language examples](native-cases.json) use Node 24. A new authorized run with `SARVAM_API_KEY` in the environment and `node scripts/native-rollout.mjs outputs/new-trial --live` uses up to 100 requests. Omit `--live` to replay a local output directory. The request ledger counts attempts before sending and prevents a failed attempt from being silently retried.

