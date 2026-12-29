# Phir Se

**Hear how a student got an answer, then send one voice reply to everyone who made the same mistake.** For x² = 3x, “I got 3” tells you a root is missing. “I cancelled x on both sides” tells you which step to revisit.

[Watch the 2:09 walkthrough](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4) · [English captions](public/walkthrough.srt) · [Open the sample class](https://phir-se-classroom.jackieboieezcool.workers.dev/demo) · [Start a live class](https://phir-se-classroom.jackieboieezcool.workers.dev/class)

## Inside the walkthrough

| Time | What to watch for |
| --- | --- |
| [0:00](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=0) | A student explains in Hinglish. Saaras v4 transcribes the recording, Sarvam 105B extracts the answer and suggests a mistake, and the student confirms it aloud. The Hindi prompts use cached Bulbul v3 audio. |
| [0:24](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=24) | The model treats “after simplifying” as evidence of division. The teacher catches the mistake and moves Coral to review. On a separate answer, Sarvam Prism returns **No clear match** in the app. |
| [0:36](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=36.4) | Hear Anu in Telugu, Kavin in Tamil and Neha in Marathi. Watch the highlighted words in each original transcript. All three describe cancelling x, so they share the **Divided by x** group. This segment replays saved Sarvam results from the [sample class](https://phir-se-classroom.jackieboieezcool.workers.dev/demo). |
| [0:51](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=51) | The teacher searches four preloaded replies. EmbeddingGemma 2 on Token Factory ranks a hint about losing a root in a different equation. The teacher can reuse it or record a new explanation. |
| [1:00](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=60) | The teacher records once for three selected students, checks Sarvam Translate’s Telugu draft and sends it with the original English audio. A separate approval enables instant replies for future confirmed matches. |
| [1:15](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=75) | The student hears the recording and speaks both roots of y² = 7y. Both screens show **Correct on retry**. |
| [1:34](https://phir-se-classroom.jackieboieezcool.workers.dev/walkthrough.mp4#t=94) | The teacher dictates a geometry question and reviews the generated keys, retry and mistake groups. A student answers 36. A follow-up reveals they added the four sides of the square. |

**How we recorded it.** Two temporary public classrooms, synthetic voices and typed examples, separate browser sessions, and real Sarvam calls. The three-language replay uses existing synthetic speech and saved transcripts and diagnoses. It required no new API calls. The recording combines screen captures with the original speech clips, cached app prompts and synthetic narration. We shortened waits and omitted private links. The teacher reviewed and re-entered the generated geometry draft, keeping two groups and the question text from a retry that arrived wrapped in JSON. The server now handles that format. Both classrooms were deleted after recording.

The live recording used **20 public requests**, including unsuccessful attempts. One translation failed verification when we selected Hindi for an English clip. We then selected English and translated a written hint into Telugu. Several vague algebra answers went to teacher review without a follow-up. A matching quote can still support a wrong conclusion, so check the student's words before sending. A successful synthetic retry verifies the submission flow. Learning outcomes with real students remain untested.

For a quick trial without spending credits, open the sample class and play two saved answers. For measured results and misses, see the [ten-language review and reply-search benchmark](scripts/paired-benchmark.md).

## Run a class

1. Open [the live classroom](https://phir-se-classroom.jackieboieezcool.workers.dev/class) on a laptop. Choose **My question** or use the **Example**. For a custom question select the language, tap **Record question**, check the transcript, then select **Generate groups and retry**. Edit the keys, retry, mistake descriptions and hints before approving them. Select **Create class** and save the private teacher link. No account or password recovery is available.
2. Scan the QR on another device or share only the student link. A fresh student page gets a random, editable alias. In the example, try **Start voice**, allow the mic and say “Teen. Dono side se x cancel kiya.” Pause for just over two seconds. Check the transcript and spoken summary. Say “haan” to submit or “nahi” and explain the correction. Typing and manual recording are available under **Type instead**.
3. The teacher sees each answer, the transcript when available, an evidence quote when one matched, and any recording. Move a learner, make a new group or tick individual recipients. Record or type once and approve the send. A newly arrived learner is never silently added to an existing selection.
4. Optional **Instant voice replies** lets the teacher pre-approve a recording for a specific mistake in this room. It applies to future voice confirmations of a verified prediction for a mistake in the approved exercise. Use generic feedback with no names. Stop a rule to prevent future matches. Manual, unclear and unconfirmed answers still need individual review.
5. Keep the phone page open or save its private return link. Visible pages poll every five seconds. The student can speak or type the retry after feedback (**y² = 7y** in the example). The teacher sees who answered correctly on retry and can send a different explanation to someone who needs help. A new reply replaces earlier feedback and resets that student's retry.

The [separate demo](https://phir-se-classroom.jackieboieezcool.workers.dev/demo) has 14 fictional students. Play the language buttons above the transcript to compare saved Bulbul recordings in ten Indian languages. The nine additional speakers all cancelled x, so they test language coverage for that mistake only. The original five Hinglish answers cover different reasoning. The sample uses stored Sarvam transcripts and classifications with the same clarification check as new answers. It runs in one tab. Its submissions never enter live classrooms.

## Voice languages

Use the **11 languages** menu near the top of Home, the sample class or a live question. Choosing a language changes the interface and speech together. Without a selection, the interface starts in English and speech uses Hinglish. Spoken questions, confirmations, follow-ups and retries support Hindi/Hinglish, English, Telugu, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi and Odia. The selection persists in the same browser tab. Teacher recordings play in their original language. Students can open the original written reply alongside a teacher-approved translation. Learner transcripts stay in their original languages. Some server errors are in English. Interface translations were drafted offline with [IndicTrans2](https://huggingface.co/adalat-ai/ct2-rotary-indictrans2-en-indic-dist-200M) and edited for classroom use. They have not been reviewed by native speakers in all ten languages.

In the sample, **Try answering** creates a response. **Feedback** shows what each learner receives. **Match learners** previews preset written hints for each language before approval. A teacher can instead pick one language or record a shared reply. Live teachers select the reply language before choosing **Use written suggestion**. Changing language never dubs an audio recording.

For a credit-free playback test, run `python scripts/demo_playback_test.py http://127.0.0.1:8896` with the local Worker running. This exercises all recordings, delayed loading, pause and resume, seeking, speed changes, highlighted phrases and switching students. `scripts/language_browser_test.py` checks language switching and a mocked Telugu submission. Both require Python Playwright with Edge.

The original-language transcript goes to the student, teacher and reasoning model. The student checks it before sending. See the [10-language test and limitations](scripts/native-rollout.md).

## Custom classes

- Ask one question with a numerical answer. The teacher recording is transcribed by Saaras and the transcript is editable. The original question audio is not stored in the classroom. Students see the reviewed text and their device reads it aloud when a suitable voice is available.
- Transcription and generation each use one request from the existing shared allowance. Sarvam 105B drafts the original key, a retry with a different key, and mistake groups in the selected language. Teachers must verify the maths and hints. **Set up manually** lets them enter the same information with no generator call. A class accepts one to five initial mistakes plus follow-up and correct reasoning. Unavailable analysis goes to manual review.
- The student link omits the lesson keys, planned groups and retry. Feedback unlocks the retry prompt. Grading compares exact numerical values, including signed decimals, fractions and unordered comma-separated sets. Use bare numbers without units. Type fractions if speech cannot resolve them. Symbolic expressions and proofs are outside this checker.
- Apply migration `0004_lessons.sql` before updating an existing installation. Existing rooms keep their original exercise. Run `node --test scripts/lesson.test.mjs` after installing the Render build dependencies to test generated plans and classification with a simulated provider.

## How voice works

The browser records mono 16 kHz WAV files. A local energy detector looks for sustained sound followed by roughly 2.2 seconds of quiet. Manual stop and a 20-second student limit remain available. Teacher clips last up to 30 seconds. This is turn-based speech, not streaming.

Saaras v4 uses codemix mode. The server builds possible answers from numbers present in the transcript. Sarvam 105B selects the student's stated answer or abstains. For number words the app keeps the earlier quote-based converter. Unsupported answers go to review. The extraction request contains no solution key.

Sarvam 105B separately suggests a reason from the original explanation. The teacher sees a quote checked against those words. Unclear reasoning can trigger a question. Unsupported suggestions go to teacher review. The server binds the diagnosis to the answer, explanation and private ticket. A changed answer needs a new confirmation. The browser never receives a provider key.

Bulbul v3 narrates fixed prompts in the selected speech language. The server caches the audio. Browser speech is a fallback. If recognition fails, keep the clip or type instead. A device can block automatic playback, in which case use the play control.

## Conversational follow-ups

Try **Start voice** in a live class, or add a new answer with **Try answering** in the demo. Explain one real step and confirm your answer. If the reasoning is unclear, Sarvam 105B can return a question in the same response as its assessment. Clear answers skip this. Saved demo records are unchanged.

The student sees the phrase behind the question. **Speak my next step** reads the question using device speech when available, then listens. Edit the transcript or type a reply. Turn off processing to send a typed detail for teacher review. The teacher sees the conversation, including any evidence used to suggest a new group. A clarification never triggers an instant recording.

With processing enabled, reassessment sends the original answer and reasoning, the maths task and relevant groups, and the conversation so far. After two questions, an invalid response, or provider failure, any unresolved answer goes to the teacher. Checks on quotes, numbers and repetition cannot guarantee that every question is relevant. The live room saves the conversation with the submission until withdrawal or class cleanup. Apply `0006_dialogue.sql` before updating.

### Offline conversation test

Build the client first. Use the local test configuration below only with Wrangler's local mode. The fixture intercepts model requests. It checks handling of scripted replies, not model quality.

```sh
npx wrangler d1 migrations apply DB --local --config scripts/dialogue-local.json
npx wrangler dev --local --config scripts/dialogue-local.json --port 8902
# In another terminal
python scripts/dialogue_browser_test.py http://127.0.0.1:8902
```

## One reply for a multilingual group

In a live class, select learners and check the **Original** language. Record a note of up to 20 seconds and choose **Transcribe recording** to make an editable draft, or write the hint yourself. Longer recordings up to 30 seconds can still be sent with manually added text. Each student's language choice at submission determines which draft they receive.

**Translate** sends the written draft and language pair to [Sarvam Translate](https://docs.sarvam.ai/api-reference/text/translate-text). Each uncached translation uses one shared request per language, independent of student count. Optional transcription sends the teacher recording to Saaras and uses one separate request. Keep names and private details out of the draft. Translation results are cached only while this group is open. Choose a specific source language for automatic translation. For Hinglish or Other, add each language manually.

Review the wording and maths, edit any draft, then **Approve & send** once. A notation check rejects some changed numbers and symbols but cannot verify meaning. Students without a matching draft receive the original. The audio is always the teacher's original recording. The device library saves the original reply only. Apply `0005_reply_languages.sql` before upgrading. Run `python scripts/reply_browser_test.py http://127.0.0.1:8871` against a local preview for a two-phone test with simulated provider responses.

## Review uncertain answers

In a live class, **Check this explanation** jumps to the first unresolved answer. A teacher can see the original reasoning, any clarifying exchange and why the answer needs attention. After an inconclusive analysis or two unanswered reasoning gaps, use **Keep in group** to confirm manual handling or choose a different group. The server rejects a group send until the flagged recipients are reviewed. A student who is still answering a follow-up is marked separately. Their teacher can intervene directly.

**Compare groups** asks [Sarvam Prism](https://docs.sarvam.ai/api/token-factory/models/sarvam-prism) to estimate which lesson group best fits, including a no-match option. This sends the maths question, possible groups, answer, reasoning and completed follow-ups. It omits audio, aliases, private links, retry questions and the answer key. Only flagged, consented submissions are eligible. The same request separately checks whether the student actually described a mathematical step. The UI shows **No clear match** when that evidence or the leading group has at most half the probability. Otherwise it displays the original group estimates. The estimates are advisory. Prism and the first assessment share a model family, and no classroom calibration has been established. No score moves a learner or sends feedback.

## Reuse a teacher reply

Saved replies stay on this device and include the original question and group description. The quick picker requires the same question, group title and description. It prioritises the recipients' languages. Open **Reply library** to filter by language, check the source question, preview audio or reuse an older reply. The original recording and text load as a draft. Review any quantities and names and approve the recipients before sending.

For a lesson mistake with other saved examples, **Find similar replies** uses [EmbeddingGemma 2 on Token Factory](https://docs.sarvam.ai/api/token-factory/models/embeddinggemma-2) to reorder up to 12 locally shortlisted alternatives by meaning. The request contains question and group metadata only. Leave personal details out of those fields. Library text and audio stay local during search. The comparison uses the same sentence-similarity prefix for both sides and discounts replies that also resemble other mistake groups in this lesson. The closest three are candidates for review. Older saves without question context are available for manual selection.

See the [paired ten-language benchmark](scripts/paired-benchmark.md) for the measured improvements and remaining errors.

Each teacher-requested comparison or semantic search uses one shared request. Local matching, filtering, preview and manual review require no model calls. New review flags apply to new assessments. Apply `0007_review.sql` before upgrading. With the offline test Worker running, use `python scripts/assist_browser_test.py http://127.0.0.1:8902` to exercise the review and reuse flow with simulated provider responses.

## Scope and data

- Hackathon prototype. One question and one retry per class. Use fictional names and consenting testers. Do not put sensitive or identifiable school records here. No voice identification, accounts, email or push notifications.
- Teacher, join and per-submission links are different bearer credentials. Anyone holding a private link has its privileges. The invitation cannot read the roster. Links use URL fragments. Treat screenshots, browser history and clipboard as sensitive.
- D1 stores room state, submissions, attached audio, feedback, retries and usage counters. Student withdrawal and teacher deletion are available. Access expires after seven days. Expired classroom rows are cleared on later room creation. Explicitly saved library copies remain in that browser's IndexedDB until removed through the demo Library. Avoid saving clips on shared devices.
- Opt-in live transcription sends audio to Sarvam. Extraction sends the transcript or correction. The fallback converter can use the previous value for mixed word and digit corrections. A numberless correction hides that value. Live diagnosis sends the answer and explanation. Fixed prompts contain no user data. The configured demo budget is shared across visitors at 60 provider calls per IST day and 180 total. A standard voice turn uses two transcriptions, one extraction and one diagnosis, plus uncached narration. Spoken retries add a transcription and extraction. Plain confirmations and free-form follow-ups skip number extraction. Each spoken clarification uses one transcription, then one reassessment if enabled. No provider key is needed for manual review.
- Maximum 60 submissions per class and 250 active rooms. Public demo quotas are shared. There is no production identity or per-user abuse protection.
- The demo measures an answer on a fresh question. It does not establish learning impact, time savings or model accuracy on classroom speech.

## Deploy directly to Cloudflare

The Cloudflare deployment uses the existing React pages and API handlers with a D1 database. The web build is shared with Render. No Postgres instance is needed for this deployment.

Run these commands from the repository root with Node 24. For an existing deployment reuse its database ID and skip creation. Use a unique service name and database for a separate installation. The generated config is ignored by Git.

```sh
npm ci
npm --prefix render ci
npm --prefix render run build
npx wrangler login --scopes account:read user:read workers_scripts:write d1:write
npx wrangler d1 create phir-se-classroom --location apac
node cloudflare/config.mjs YOUR_D1_UUID
npx wrangler d1 migrations apply DB --remote --config cloudflare/wrangler.json
npx wrangler deploy --config cloudflare/wrangler.json --secrets-file /path/to/voice.env
```

Keep the secrets file outside the repo with only `SARVAM_API_KEY`. Later deploys can omit `--secrets-file` to preserve the existing secret. The classroom, sample and database readiness routes are `/class`, `/demo` and `/healthz`. Run migrations with `--local` instead of `--remote` for isolated testing, then use `npx wrangler dev --config cloudflare/wrangler.json --local --port 8896` and `node scripts/classroom.test.mjs http://127.0.0.1:8896`.

## Deploy to Render

[Deploy Phir Se to Render](https://render.com/deploy?repo=https://github.com/JACKIEBOIEEZCOOL/vocalizer)

The Blueprint provisions a free Node web service and a free Postgres database in Singapore. Enter `SARVAM_API_KEY` as a secret when prompted. Keep the database URL internal. Use `/class` for a live classroom or `/demo` for the separate practice session. The health check is `/healthz`.

- Render starts with an empty database and an independent 60/day and 180 lifetime provider budget. The original Site keeps its rooms, private links and counters. Creating another deployment with the same provider key increases potential usage.
- [Free Render Postgres expires after 30 days](https://render.com/docs/free). The free web service sleeps after 15 idle minutes, so allow time for a cold start before sharing the QR. Automatic deploys are off. Deploy a newer commit manually when ready.
- The Render build uses the React pages and API handlers in `app/`. The Node process adapts the D1 query calls to Postgres. Only client assets are served. Persistent audio, feedback and counters live in Postgres. The server applies the existing schema at startup.
- For local testing, set `DATABASE_URL` to a dedicated local Postgres database. From the repository root with Node 24, run `npm --prefix render ci`, `npm --prefix render run build`, then `npm --prefix render start`. The default local port is 10000. The API key is optional for manual review.
- Run `npm --prefix render test` against local Postgres, then `node scripts/classroom.test.mjs http://127.0.0.1:10000` with the server running. For browser checks pass that URL to both Python tests in `scripts/`.

## Local Cloudflare setup

Use Node 22.13+ and npm. The app runs on Vinext, React, Cloudflare Workers and a D1 binding named DB. The public source omits the hosted project's ID. For your own deployment configure a new hosting project and DB. Keep any SARVAM_API_KEY in a server secret.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_limits.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_classroom.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_prepared.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0004_lessons.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0005_reply_languages.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0006_dialogue.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0007_review.sql
npm start -- --port 8871
```

On a second terminal, run the following tests. Integration checks create and delete temporary local rooms. The optional browser test requires Python, Playwright, Edge, opencv-python and numpy. It uses simulated microphone input and mocked speech responses.

```sh
node --experimental-strip-types scripts/guard.test.mjs
node --experimental-strip-types scripts/timing.test.mjs
node --experimental-strip-types scripts/voice.test.mjs
node scripts/classroom.test.mjs
python scripts/browser_test.py
```

Use HTTPS for microphone access on phones. Fonts are self-hosted with licenses under public/fonts. Icons use Lucide. QR codes are generated locally using qrcode.react.

