# Phir Se

A voice-first maths classroom for a phone and a laptop. Two learners can both answer **3** to **x² = 3x** for different reasons. Their teacher can hear the difference and record one explanation for each group.

## Run a class

1. Open [the live classroom](https://phir-se-classroom.amogh-kondip-1726.chatgpt.site/class) on a laptop. Select **Create class** and save the private teacher link. No account or password recovery is available.
2. Scan the QR on another device or share only the student link. A fresh student page gets a random, editable alias. Try **Start voice**, allow the mic and say “Teen. Dono side se x cancel kiya.” Pause for just over two seconds. Check the transcript and spoken summary. Say “haan” to submit or “nahi” and explain the correction. Typing and manual recording are available under **Type instead**.
3. The teacher sees each answer, the transcript when available, an evidence quote when one matched, and any recording. Move a learner, make a new group or tick individual recipients. Record or type once and approve the send. A newly arrived learner is never silently added to an existing selection.
4. Optional **Instant voice replies** lets the teacher pre-approve a recording for a specific mistake in this room. It applies to future voice confirmations of a verified prediction for cancelled x, rejected zero or a single checked value. Use generic feedback with no names. Stop a rule to prevent future matches. Manual, unclear and unconfirmed answers still need individual review.
5. Keep the phone page open or save its private return link. Visible pages poll every five seconds. The student can speak or type the retry for **y² = 7y**. The teacher sees who answered correctly on retry and can send a different explanation to someone who needs help. A new reply replaces earlier feedback and resets that student's retry.

The [separate demo](https://phir-se-classroom.amogh-kondip-1726.chatgpt.site/demo) uses five fictional names, synthetic Bulbul recordings and previously captured Sarvam transcripts and classifications. It runs in one tab. Its submissions never enter live classrooms.

## How voice works

The browser records mono 16 kHz WAV files. A local energy detector looks for sustained sound followed by roughly 2.2 seconds of quiet. Manual stop and a 20-second student limit remain available. Teacher clips last up to 30 seconds. This is turn-based speech, not streaming.

Saaras v4 transcribes Hindi–English speech in codemix mode. A conservative parser looks for a stated answer independently of the solution. Sarvam 105B suggests a reason from the submitted words. Quote checks and contradiction rules can send ambiguous reasoning to a follow-up. The server binds a suggestion to the exact answer, explanation and private ticket so confirmation can reuse the diagnosis without a second model call. The browser never receives a provider key.

Bulbul v3 narrates a fixed set of Hindi prompts, cached server-side. Browser speech is a fallback. If recognition fails, keep the clip or type instead. A device can block automatic playback, in which case use the play control.

## Scope and data

- Hackathon prototype. One equation and one retry. Use fictional names and consenting testers. Do not put sensitive or identifiable school records here. No voice identification, accounts, email or push notifications.
- Teacher, join and per-submission links are different bearer credentials. Anyone holding a private link has its privileges. The invitation cannot read the roster. Links use URL fragments. Treat screenshots, browser history and clipboard as sensitive.
- D1 stores room state, submissions, attached audio, feedback, retries and usage counters. Student withdrawal and teacher deletion are available. Access expires after seven days. Expired classroom rows are cleared on later room creation. Explicitly saved library copies remain in that browser's IndexedDB until removed through the demo Library. Avoid saving clips on shared devices.
- Opt-in live transcription sends audio to Sarvam. Live diagnosis sends the answer and explanation. Fixed prompts contain no user data. The configured demo budget is shared across visitors at 60 provider calls per IST day and 180 total. A standard voice turn uses two transcriptions and a diagnosis, plus uncached narration. No provider key is needed for manual review.
- Maximum 60 submissions per class and 250 active rooms. Public demo quotas are shared. There is no production identity or per-user abuse protection.
- The demo measures an answer on a fresh question. It does not establish learning impact, time savings or model accuracy on classroom speech.

## Local setup

Use Node 22.13+ and npm. The app runs on Vinext, React, Cloudflare Workers and a D1 binding named DB. The public source omits the hosted project's ID. For your own deployment configure a new hosting project and DB. Keep any SARVAM_API_KEY in a server secret.

```sh
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_limits.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_classroom.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0003_prepared.sql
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

