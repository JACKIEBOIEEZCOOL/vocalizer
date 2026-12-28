# Spoken answer extraction

80 independent Sarvam 105B Conversations requests at temperature 0.1. Each of the four methods saw the same 20 transcripts and previous answers in rotating order. The model received no answer key. All 80 requests returned successfully.

| Method | Exact decisions | Wrong suggestions | Missed answers | Invalid outputs |
|---|---:|---:|---:|---:|
| A · JSON status, values and quote | 13 | 2 | 5 | 6 |
| B · JSON with status-specific array constraints | 13 | 2 | 5 | 0 |
| C · Direct numbers | 13 | 4 | 3 | 3 |
| D · Verbatim phrase, checked and converted locally | 17 | 1 | 2 | 4 |

An exact decision includes returning no value when the expected answer is blank. Wrong means a nonempty suggestion that disagrees with the expected value. Missed means no suggestion for a known answer. Invalid outputs overlap those categories. In D they include both ungrounded quotes and phrases that the converter rejected. Two of D's correct abstentions came from rejected outputs (3 and 15).

We chose D by fewest wrong suggestions, then most exact decisions. D took 9 from “I tried 3 and got 9” (10), missed the stated 3 in a Hindi explanation (5), and copied a previous 3 absent from a method correction (19), which the verifier rejected. D handled both explicit replacements and both withdrawals in the five correction cases.

This is a single comparison on a small development set. The first five inputs are saved transcripts of synthetic speech. The other 15 are written cases. It measures extraction after transcription and says nothing about microphone accuracy. Changes based on these results require fresh cases to estimate improvement.

See [inputs](extraction-cases.json) and [runner](extraction-trial.mjs). Run with Node 24 and SARVAM_API_KEY set in the server environment. `node scripts/extraction-trial.mjs outputs/run.jsonl --live` spends up to 80 calls. Omit `--live` to score an existing log offline.
