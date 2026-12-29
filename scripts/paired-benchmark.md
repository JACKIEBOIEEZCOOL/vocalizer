# Teacher review and reply search across ten languages

**Prism withheld all ten unsupported diagnoses and retained all ten clear corrections.** Search improved from 67 to 79 correct first picks out of 120 on two new questions. Keep the three suggestions available for teacher review. The first pick was still wrong 41 times.

We spent 50 direct Sarvam requests on synthetic text. We compared [the previous implementation](https://github.com/JACKIEBOIEEZCOOL/vocalizer/commit/a1b5409552cc7544edacd9c43d152e067386a98a) against the new teacher tools on identical cases. Nothing went through the public quota. We measured the teacher's optional **Compare groups** and **Find similar replies** actions. The initial 105B assessment, voice recognition and student learning were outside this test.

## Prism

Each language got one vague answer and one corrected explanation, one per problem. The problems were an 8 by 5 rectangle's area and the sum of 1/2 and 1/3. We varied which problem had the vague answer. Each guess gave a number consistent with a specific mistake. Each correction abandoned a plan and supplied a final step after a follow-up. The ten target corrections covered all six mistakes.

| Correct decisions | Previous leading choice | New raw leading choice | New teacher display |
|---|---:|---:|---:|
| No clear match on a guess | 0/10 | 2/10 | 10/10 |
| Pick the actual step after correction | 10/10 | 10/10 | 10/10 |

Each new [Prism request](https://docs.sarvam.ai/api/token-factory/decisions-api) also asks whether the student explicitly used a mathematical step. Both that yes probability and the winning group probability must exceed half to display estimates. Otherwise the teacher sees **No clear match** with no speculative percentages. This majority rule was chosen before the run. There are no language, phrase, numeric answer or topic exceptions. Both judgments come from one model.

Evidence ranged from 3.3% to 15.2% for guesses and from 91.9% to 96.5% for corrections. In Bengali, the raw choice gave 82% to a mistake despite only 7% evidence. The separate check withheld it. Without that check, the new prompt and group majority alone would still show three unsupported diagnoses. Direct median latency was 70 ms before and 81.5 ms after, with 4,294 and 5,874 input tokens respectively across 20 requests each. These timings exclude the app and speech pipeline.

The first Hindi vague request used numeric string option IDs because the fixture supplied indices. Its initial parser expected numeric values. We retained the original response, used string IDs for both sides of that pair, and used normal classroom IDs everywhere else. Excluding this pair gives 0/9 versus 9/9 on vague answers. No paid retries.

## Reply retrieval

The new questions each have three possible mistakes. Each of the six current groups searches six saved paraphrases, including three from the other question. We evaluated same-language and English libraries separately. A second test repeats the [earlier four-way quadratic task](assist-benchmark.md) with the same concise metadata. The earlier study included an English query set, excluded here. Each row below counts exact first picks. The last column counts the correct item anywhere in the three suggestions.

| Test | Previous | Symmetric only | Shipped | Top three before → after |
|---|---:|---:|---:|---:|
| New, same language | 32/60 | 35/60 | 39/60 | 60 → 60 |
| New, English | 35/60 | 35/60 | 40/60 | 60 → 60 |
| Quadratic, same language | 24/40 | 21/40 | 24/40 | 38 → 38 |
| Quadratic, English | 20/40 | 26/40 | 32/40 | 38 → 40 |

The middle arm uses [EmbeddingGemma 2's sentence similarity prefix](https://docs.sarvam.ai/api/token-factory/models/embeddinggemma-2) for both descriptions. The shipped score doubles the candidate's cosine similarity to the target and subtracts its average similarity to all mistake groups in the lesson, including the target. This discounts candidates that resemble everything. A one-group lesson reduces to plain cosine. Each language used one batch of 60 distinct inputs for all arms, 22,816 input tokens across ten batches. We replayed indexed vectors through the app's ranking functions. The median 332 ms batch time is for this experiment, not a typical classroom search.

| Language | New local /6 | New English /6 | Quadratic local /4 | Quadratic English /4 |
|---|---:|---:|---:|---:|
| Hindi | 2 → 4 | 4 → 5 | 3 → 3 | 2 → 4 |
| Telugu | 3 → 2 | 3 → 4 | 3 → 3 | 3 → 3 |
| Tamil | 3 → 4 | 6 → 5 | 2 → 0 | 2 → 1 |
| Kannada | 3 → 5 | 3 → 4 | 2 → 3 | 2 → 3 |
| Malayalam | 3 → 5 | 3 → 3 | 4 → 4 | 2 → 4 |
| Bengali | 5 → 5 | 5 → 3 | 3 → 3 | 2 → 4 |
| Marathi | 3 → 3 | 4 → 5 | 2 → 2 | 2 → 4 |
| Gujarati | 3 → 3 | 2 → 4 | 1 → 2 | 1 → 2 |
| Punjabi | 3 → 3 | 2 → 3 | 3 → 3 | 2 → 4 |
| Odia | 4 → 5 | 3 → 4 | 1 → 1 | 2 → 3 |

The English reply for losing a root through division went from 0/10 to 8/10 first picks. The English fraction multiplication paraphrase fell from 4/10 to 0/10. Unchanged numerators stayed at 0/10 in the local banks. Both weak cases were always in the first three. Exploratory full subtraction of the lesson mean on cached vectors dropped fresh top-three hits to 91/120, so we kept the original scoring rule.

Only three replies in each fresh bank concerned the correct question. A system that identified the question alone could get all 120 top-three hits. One paraphrase per concept and repeated translations cannot establish language proficiency, robustness to noisy speech or quality in a large library. Test additional phrasings, closely competing replies to the same question, missing matches and real student explanations before using a first pick automatically.

## Reproduction

[Cases](paired-cases.txt) · [Scored results](paired-results.json) · [Runner](paired-live.mjs)

Run from the repository root with both project and render dependencies installed and the baseline commit in Git history. `node scripts/paired-live.mjs` only replays raw caches in the original ignored outputs directory. A fresh paid run requires the SARVAM_API_KEY environment variable and `--live`. The runner records attempts before network access and stops at 50. The committed results contain the two Prism decisions and ordered shortlist indices for each arm. The expected search index follows the zero-based row order in the cases file. The legacy order is division, rejection, checking, sign. Raw vectors and credentials are excluded.
