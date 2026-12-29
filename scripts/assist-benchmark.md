# Multilingual teacher tools · live benchmark

**Use embeddings for ranking, keep teacher review, and treat Prism’s leading option cautiously on vague answers.** This test used 33 real Sarvam requests against the code at [9252972](https://github.com/JACKIEBOIEEZCOOL/vocalizer/commit/9252972). No paid tests ran through the public site. All inputs were synthetic text or existing synthetic speech transcripts.

## Results by language

Prism’s columns show the winning option and its probability, rounded to the nearest percent. Expected winners were **Unclear** and **Rejected zero**, respectively. Search columns count correct first-place matches among four queries. The English bank is the same as the local bank for English, so it counts only once.

| Language | Vague answer | Correction | Same language | English replies |
|---|---|---|---:|---:|
| English | Divided 60% | Rejected zero 96% | 2/4 | — |
| Hindi | Checked 40% | Rejected zero 95% | 3/4 | 2/4 |
| Telugu | Unclear 29% | Rejected zero 93% | 3/4 | 3/4 |
| Tamil | Checked 35% | Rejected zero 94% | 2/4 | 2/4 |
| Kannada | Checked 56% | Rejected zero 95% | 2/4 | 2/4 |
| Malayalam | Unclear 36% | Rejected zero 95% | 4/4 | 2/4 |
| Bengali | Divided 32% | Rejected zero 94% | 3/4 | 2/4 |
| Marathi | Divided 50% | Rejected zero 92% | 2/4 | 2/4 |
| Gujarati | Divided 40% | Rejected zero 95% | 1/4 | 1/4 |
| Punjabi | Rejected zero 36% | Rejected zero 96% | 3/4 | 2/4 |
| Odia | Checked 33% | Rejected zero 95% | 1/4 | 2/4 |

## Prism

The production comparison request for x² = 3x was used with answer 3. The four options were cancelling x, rejecting zero, checking one value, and insufficient evidence. No correct-answer option was available for an incomplete answer.

- **Vague, 2/11.** The student gave 3 and could not remember the method. Only Telugu and Malayalam returned insufficient evidence first. Four responses chose division, four chose checking one value, and one chose rejecting zero. English picked division with 60.2% despite no evidence for it.
- **Correction, 11/11.** The student described an abandoned plan to divide, then factoring. When asked about the resulting values, the student said they discarded zero. All eleven chose rejection. Top probabilities ranged from 92.2% to 96.0%. Every correction had the same target label. This does not measure the model’s ability to distinguish different corrections.
- **Historical comparison.** Five vague examples were unchanged from [the previous run](native-results.json). Raw 105B picked insufficient evidence on 3/5, Prism on 1/5. The earlier app’s additional checks routed all five to follow-up. The correction cases include new context and cannot be compared directly with that run.

There was a large gap between the top probabilities for the two templates. Any probability cutoff chosen here would be fitted to these examples. Test it on new cases with varied expected labels before using it to route answers. The two templates differ in length, detail and number of turns, so this cannot establish whether a particular language caused an error.

## EmbeddingGemma 2

For each language, a single batch embedded four new descriptions and four saved paraphrases about the same equation. The ten Indian-language batches also embedded four English alternatives. We used the app’s query and document prefixes, cosine scorer, and local ranker. Each query was scored separately against each bank. The class labels stayed out of the text sent to the model. Descriptions occupied the title slot with no separate description field, so this tests concise topic text, not full UI records. No identical saved topics, recordings, teacher reply bodies or exact shortcuts were used.

| Reply bank | Embedding first | Local first | Embedding top three | Local top three |
|---|---:|---:|---:|---:|
| Same language, including English | 26/44 | 20/44 | 42/44 | 44/44 |
| Indian language to English | 20/40 | 10/40 | 38/40 | 30/40 |

The fixed local recency order was division, rejection, checking and sign. Over all 24 recency permutations the local first-place count ranged from 11 to 21 for same-language queries and stayed at 10 for English retrieval. Same-language local top-three counts ranged from 29 to 44. A random ranking of four replies already puts the right answer in the top three 75% of the time.

| Expected mistake | Same language first | English replies first |
|---|---:|---:|
| Cancelled x | 6/11 | 0/10 |
| Rejected zero | 6/11 | 9/10 |
| Checked only one value | 3/11 | 2/10 |
| Moved a term without changing its sign | 11/11 | 9/10 |

For English retrieval, 38 of 40 winning replies were the sign or rejection examples. The English cancellation query also ranked the English division reply third. The one saved paraphrase may be a poor match. A discriminating next test would keep the queries fixed and vary only the English saved wording, then repeat with other equations and a larger bank. The four descriptions per language are translations of the same concepts, not independent evidence of language proficiency.

## Run details

22 Prism requests used 4,548 input tokens. 11 embedding requests used 3,893 input tokens. Median direct request times including response download were 74.5 ms and 118 ms respectively. These measurements exclude microphone, transcription, UI and Worker delays.

[Cases](assist-cases.txt) · [Recorded scores and rankings](assist-results.json) · [Runner](assist-live.mjs)

The runner uses the production pure functions bundled with a local provider binding. No key is committed. Running it without flags only replays locally cached responses in the original workspace. To run a new paid benchmark from a fresh checkout, install the project and render dependencies, set SARVAM_API_KEY in the process environment and run node scripts/assist-live.mjs --live. Each attempt is logged before network access. A fresh run permits up to 33 attempts, with no automatic retry. Only the scored synthetic examples are checked in. Raw response caches stay in the ignored outputs directory.
