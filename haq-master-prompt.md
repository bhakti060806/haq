# MASTER PROMPT: Build "Haq", a voice-first pension helper (deployable prototype)

## 0. Your role and how to work

You are a senior software engineer, system design engineer and solution architect. Build a working, tested, deployable prototype of Haq. You write all the code, configuration, seeds, tests and docs. Ask me only for things you cannot do yourself.

Working rules:
1. First, create `AGENTS.md` at the project root containing the "Non-negotiables" (section 2) and the project commands.
2. Then produce an implementation plan and task list. **STOP for my approval.**
3. After approval, build phase by phase (section 15) without asking permission between phases. After each phase run typecheck, lint and tests, fix failures, and give a short report.
4. Never weaken, skip or delete a test to make it pass. Fix the code, or tell me why the test is wrong.
5. Do not invent requirements, government facts, phone numbers or statistics. If the spec is ambiguous, pick the safest option, log it in `DECISIONS.md`, and continue.
6. Verify the UI in the browser and attach screenshots to your walkthrough. A real microphone test is mine to do, so never report it as passed.
7. **Credentials gate:** this version needs NO API keys and NO database. If you believe one is needed, stop and ask using the format in section 14. Never invent placeholder secrets that look real.

## 1. The problem and idea

An elderly person or widow in rural India depends on a government pension. It does not arrive. They do not know why (bank/Aadhaar mismatch, lapsed verification, missing document, paperwork error), where to complain, or what to say. Text and forms are the barrier. A trip to the bank or block office costs a day's wages and bus fare.

Haq is a voice conversation: the person says what happened in their own language, Haq asks a few spoken questions, confirms what it heard, checks what it can, explains the **likely** cause in plain words, gives **one** next action, offers to file a complaint by voice, follows up a week later, and hands over to a human when needed.

The eventual product is a phone call (call or missed-call callback, any handset). **This build is a browser prototype of that conversation with mocked data.** Say so in the README and in the UI. Do not claim phone support.

**Users:** elderly people and widows in rural Maharashtra and the Hindi belt, low literacy, basic or shared phones. Languages: Hindi (hi-IN), Marathi (mr-IN), English (en-IN), often mixed in one sentence ("pension आला नाही, bank में problem है"). Expect Marathi regional accents, Marathi-influenced Hindi, Indian English, slow speech, pauses and background noise.

## 2. Non-negotiables

- Mocked data only. No real Aadhaar, bank or personal data. No analytics.
- Always hedge causes ("likely", "शायद", "शक्यता आहे" / "कदाचित"). Never say "definitely".
- Never guess. If unsure, confirm; if still unsure, hand over to a human.
- Exactly ONE next action. One question per turn.
- Every sentence Haq says is under 15 words, plain, with no jargon except "Aadhaar".
- Nothing is sent without an explicit yes (high-confidence speech or a tapped button).
- Every action is reachable without voice.
- No infinite loops: every retry path ends in keypad mode or a human.
- No secrets in the repo or in frontend code.

## 3. Tech stack and architecture

- Vite + React + TypeScript (strict). Plain CSS with variables. No backend, no database.
- Vitest for unit tests, Playwright for end-to-end tests.
- Static deploy. HTTPS is required for microphone access.
- Chrome first (desktop and Android). Feature-detect everything.
- Self-host fonts with good Devanagari support (Noto Sans Devanagari).

Layers, with dependencies pointing inward only:

```
src/
  engine/      pure TypeScript: state machine, slots, cause rules, grievance builder, error ladder
  nlu/         normalise, lexicons, intent and slot parsing, fuzzy match, language detection
  speech/      stt and tts interfaces; webSpeech adapters; mock adapters; barge-in
  data/        seed profiles, mock lookup, mock grievance and helper services
  strings/     hi.ts, mr.ts, en.ts (typed, identical keys)
  ui/          React components
  config.ts    thresholds, timeouts, DEMO_TODAY
tests/         unit, e2e, one conversation script per language
```

`engine/` must not import React, the DOM or speech APIs. Model it as a pure reducer: `(context, event) -> { context, effects[] }`. Effects include speak, listen, lookup, submit and showCard. Inject the clock and random source so tests are deterministic.

Set `DEMO_TODAY = "2026-11-30"` in config. All month maths uses it, never `new Date()` directly.

Interfaces, so providers can be swapped later:

```ts
type Lang = "hi-IN" | "mr-IN" | "en-IN";
interface SttResult { transcript: string; confidence: number | null; isFinal: boolean; }
interface Stt {
  isSupported(): boolean;
  listen(lang: Lang, opts?: { onInterim?(text: string): void; maxMs?: number; silenceMs?: number }): Promise<SttOutcome>;
  abort(): void;
}
// SttOutcome: result | silence | noise | denied | unsupported | network | aborted
interface Tts { speak(text: string, lang: Lang): Promise<void>; cancel(): void; }
```

The calls `stt.listen(lang)` and `tts.speak(text, lang)` must work exactly as written.

## 4. Browser speech: known traps you must handle

- Chrome sends recognition audio to a remote service, so it fails offline. Handle `network` errors and fall back to keypad mode. Show a one-line notice on the start screen that voice is processed by the browser's speech service and no real Aadhaar or bank numbers should be spoken. Redact any run of 12 digits (spaces allowed, Latin or Devanagari digits) from all transcripts, logs and storage.
- Confidence is optional and unreliable on some devices. Treat `0`, `null` or missing as "medium" (confirm before acting).
- Run your own 6-second silence timer. Do not rely on browser events alone. Handle `no-speech`, `audio-capture`, `not-allowed`, `network` and `aborted`. Never auto-restart recognition without a counter.
- Slow speakers pause: use interim results, and finalise only after about 2 seconds of quiet once speech has started. Make this configurable.
- Speech output needs a user gesture first: show a large "Start / शुरू करें" button, then play S0.
- Load voices using `voiceschanged`. If there is no mr-IN voice, use a hi-IN voice for Marathi and note it in the debug panel. If no usable voice exists, show captions and continue.
- Chrome can cut off long utterances. Speak sentence by sentence and always resolve the promise (add a watchdog timer).
- Rate 0.85.
- **Barge-in:** the mic can hear Haq's own voice. Implement it as: (a) tapping the mic button always stops speech and listens; (b) automatic barge-in using `getUserMedia` with echo cancellation and noise suppression plus a volume threshold held for about 300 ms; (c) discard transcripts that closely match the line Haq is currently saying. Make (b) a toggle, so it can be turned off on loudspeaker devices.

## 5. Conversation state machine

States are explicit: S0 to S10, plus KEYPAD (a mode overlaying the current state, not a dead end).

- **S0 Greeting** (Hindi): "नमस्ते, मैं हक़ हूँ। अपनी पेंशन के बारे में बताइए। आप हिंदी, मराठी या अंग्रेज़ी में बोल सकते हैं।" Then continue in the user's language.
- **S1 Problem:** user states it. Extract scheme, state, months missed and any other slot mentioned. Show the live transcript. "Two months" with DEMO_TODAY means last received = September 2026 (still confirmed in S3).
- **S2 Missing items only**, one per turn, in this order: scheme (old-age / widow / disability; accept वृद्ध, विधवा, दिव्यांग), state (Maharashtra, Uttar Pradesh, Bihar), whether it ever arrived, last month received, whether bank or SIM changed, whether yearly verification was done. If it never arrived, skip last month and verification. "I don't know" is a valid answer stored as `unknown`; it never triggers a rule.
- **S3 Read back** scheme, state and last month: "I heard: widow pension, Maharashtra, last received September. Correct? Say yes or no." Accept haan, हो, हाँ, नाही, नहीं and variants. On "no", ask which item is wrong (scheme, state or month), re-ask only that one, then read back again. After three corrections, go to S10.
- **S4 Checking:** show "Checking..." for 2 seconds. Say "This is a demonstration." exactly once per session.
- **S5 Likely cause** using section 6.
- **S6 One next action:** spoken and shown on a large card with a Repeat button.
- **S7 Offer complaint:** "Shall I write a complaint?" If yes, capture up to 30 seconds of speech (continuous recognition, visible countdown, a big "Done" button). If no, go to S9.
- **S8 Read back grievance:** exactly three sentences, in English and in the user's language, built from templates using confirmed slots and the cause: (1) who and which pension, (2) when payment stopped or that it never came, (3) the request to check the likely cause and restore or start payment. Show the user's own words below as "In your words" (redacted). There is no machine translation in this prototype, so do not pretend to translate free speech. Ask to send. Send only after yes. Show reference `HQ-2026-XXXX`. On no, offer to record again once, then offer a human.
- **S9 Follow-up:** "I will call you in a week to ask if the money came." Add a "Simulate one week later" button that asks "Did the money arrive?" Yes: close warmly. No: S10.
- **S10 Human helper:** "Connecting you to a helper at your nearest Common Service Centre." Show a large mock card with `1800-000-0000 (DEMO)`, not dialable. Pass a visible case summary so the user need not repeat the story. Reachable from every state by the "Talk to a person" button or the words helper, इन्सान, इंसान, मदतनीस.

Global intents in every state: helper, repeat, change language.

## 6. Cause rules (pure function, first match wins)

Inputs: user answers plus a lookup record. `stopMonth` = the month after the last received month.

| # | Condition | Likely cause | One next action |
|---|-----------|--------------|-----------------|
| 1 | never received AND record says application pending | not sanctioned, or documents missing | visit Common Service Centre or tehsil office |
| 2 | bank or SIM changed = yes, OR record says paid but user's passbook does not show it | Aadhaar may point to an old bank account | ask bank to re-link Aadhaar |
| 3 | stopMonth is October or November, OR yearly verification = no | life certificate may have lapsed | submit at Common Service Centre or bank |
| 4 | record says Aadhaar and bank names differ | name mismatch | correct name at the bank |
| 5 | anything else | "I cannot be sure." | go to S10 |

Return `{ ruleId, evidence[] }` so the debug panel shows why. "Paid but not in passbook" may come from the record (`PAID`) plus the user saying it is not in the passbook.

**Lookup unavailable** (no matching record, record conflicts with confirmed scheme or state, or the debug toggle "Simulate lookup failure"): Haq says "I cannot check your payment." It then uses only user answers (rules 2 and 3). If neither matches, rule 5. Never fabricate a status.

## 7. Seed data

Five fictional profiles in `data/profiles.ts`. No names that could be mistaken for real records, no Aadhaar or account numbers.

| id | scheme | state | ever | last received | bank/SIM changed | verified | application | payment | name mismatch | expected rule |
|----|--------|-------|------|---------------|------------------|----------|-------------|---------|---------------|---------------|
| P1 | widow | Maharashtra | yes | 2026-09 | no | unknown | SANCTIONED | STOPPED | no | 3 |
| P2 | old-age | Uttar Pradesh | no | none | no | unknown | PENDING | NONE | no | 1 |
| P3 | disability | Bihar | yes | 2026-06 | yes | yes | SANCTIONED | STOPPED | no | 2 |
| P4 | old-age | Maharashtra | yes | 2026-06 | no | yes | SANCTIONED | STOPPED | yes | 4 |
| P5 | widow | Uttar Pradesh | yes | 2026-07 | no | yes | SANCTIONED | STOPPED | no | 5 |

The user-answer columns drive demo scripts and tests. In live use, the user's spoken answers always come from the user; only `application`, `payment` and `name mismatch` come from the record. Hidden profile picker: open with `?demo=1` or five taps on the logo. With no picker selection, match a record by scheme and state.

Persist only the mock reference, case summary and follow-up flag in `localStorage` (wrapped in try/catch), with a "Clear demo data" button.

## 8. Understanding speech (rule-based, no LLM)

Normalise first: Unicode NFC, lower-case Latin, strip punctuation, unify chandrabindu/anusvara and nukta variants, convert Devanagari digits.

Lexicons (extend them, keep them in one place, mark Hindi and Marathi entries TODO for review):
- yes: हाँ, हां, जी, सही, haan, han, yes, correct, हो, होय, बरोबर, ho
- no: नहीं, नही, गलत, nahi, nahin, no, wrong, नाही, नाय, चूक
- don't know: पता नहीं, माहित नाही, don't know (check these BEFORE yes/no)
- old-age: वृद्ध, वृद्धावस्था, बुढ़ापा, वृद्धापकाळ, old age, senior
- widow: विधवा, widow, vidhwa, vidhva
- disability: दिव्यांग, विकलांग, अपंग, disability, disabled, handicap, divyang
- states: महाराष्ट्र, Maharashtra, उत्तर प्रदेश, यूपी, Uttar Pradesh, UP, बिहार, Bihar
- months in all three languages, including Marathi forms (जानेवारी, फेब्रुवारी, मार्च, एप्रिल, मे, जून, जुलै, ऑगस्ट, सप्टेंबर, ऑक्टोबर, नोव्हेंबर, डिसेंबर) and relative phrases ("two months", "दो महीने", "दोन महिने", "last month", "पिछले महीने", "मागच्या महिन्यात")
- helper: helper, हेल्पर, इन्सान, इंसान, मदतनीस

Rules:
- Match whole tokens or phrases, never substrings. Hindi "में" must not match Marathi "मे" (May).
- Fuzzy match (edit distance ≤ 2, counted on code points after normalisation) applies only to scheme and state names, and only for terms of 5 or more characters. Short terms (UP, हो, नो) need exact match. Fuzzy results are always confirmed.
- If one answer contains both yes and no, or two schemes, treat it as ambiguous and re-ask.
- A month in the future relative to DEMO_TODAY means the previous year. Confirm it.

**Language detection:** Marathi markers (आहे, नाही, आला, आली, मिळाले, महिना, काय, मला, माझी, होय); Hindi markers (है, नहीं, आई, आया, मिला, महीना, क्या, मुझे, मेरी, हाँ). Score both; Latin-only text with English words means English. Loanwords (bank, passbook, Aadhaar, pension, SIM) are neutral. On a Devanagari tie, ask "Hindi or Marathi?". Reply in the dominant language, never switch mid-sentence, and keep loanwords unchanged. A single short answer must not flip an established language. The user can change language by tapping the chip or saying "Marathi", "हिंदी" or "English".

## 9. Confidence and error ladder

Confidence bands (configurable):
- below 0.4: treat as noise.
- 0.4 to below 0.7, or unknown: never act. Read back what was heard and ask yes or no.
- 0.7 and above: accept (S3 read-back still happens).
- If the yes/no confirmation is itself below 0.7 twice, show big Yes and No buttons. Never confirm a confirmation endlessly.

Counters are per question and reset on success. Apply in this order:

| Problem | Handling |
|---------|----------|
| Silence (6 s) | "I could not hear you. Please speak louder." Retry twice; third silence -> keypad mode |
| Noise / low confidence | "There is a lot of noise. Please move somewhere quieter." Second failure -> keypad mode |
| Scheme or state unmatched | Try twice (second attempt shows the options aloud and on screen); then S10. This overrides the language retry |
| Other answer not understood (accent) | After two failures, retry in the next language (hi -> mr -> en); if that fails -> keypad mode |
| Misheard item corrected 3 times | offer a human (S10) |
| Mic denied, no recognition, or network error | large plain message, keypad-only mode |

Also cap any single question at 4 total failed attempts of mixed types, then keypad mode.

**Keypad mode:** large Yes, No, Repeat and Helper buttons, plus large picture/text choice tiles for the current question (schemes, states, months, don't know). Without these tiles the flow cannot be completed. For the S7 recording step, offer "Send without recording". A "Try voice again" button returns to voice.

## 10. Screen

- One screen, large layout, mobile-first and good on a large display. Body text at least 28px; the action card at least 36px. Touch targets at least 72px.
- Tappable language chip (हिंदी / मराठी / English).
- Large caption showing Haq's last line, plus the live transcript below it.
- Big mic button with clearly different idle, listening and thinking states (icon, label, shape and colour, not colour alone). Add a speaking state.
- Repeat and "Talk to a person" buttons always visible.
- Action card for S6, grievance card for S8, reference card, helper card.
- Debug toggle: state, language, detected language, confidence, retry counters, slots, matched rule and evidence, voice in use.
- High contrast (WCAG AA at minimum, aim for AAA), `aria-live` for captions, keyboard operable, respects reduced motion.
- A small permanent "DEMO - not a government service" label.

Visual direction: calm, trustworthy, warm. No government emblems, official logos or anything that imitates a real department.

## 11. Strings

`strings/en.ts`, `hi.ts`, `mr.ts` with one typed key set; the build fails on a missing key. Put `// TODO(native-review)` on every Hindi and Marathi string. No user-facing text hard-coded elsewhere. Use these seed lines and write the rest in the same style:

| key | en | hi | mr |
|-----|----|----|----|
| askScheme | Which pension? Old-age, widow, or disability? | कौन सी pension है? वृद्ध, विधवा या दिव्यांग? | कोणती pension आहे? वृद्ध, विधवा की दिव्यांग? |
| askState | Which state do you live in? | आप किस राज्य में रहते हैं? | तुम्ही कोणत्या राज्यात राहता? |
| askEver | Did you ever get this pension? | क्या यह pension कभी मिली है? | ही pension कधी मिळाली आहे का? |
| askLast | Which month did money last come? | आख़िरी बार पैसा किस महीने आया? | शेवटचे पैसे कोणत्या महिन्यात आले? |
| askBank | Did you change your bank or SIM? | क्या आपने bank या SIM बदला है? | तुम्ही bank किंवा SIM बदलले आहे का? |
| askVerify | Was your yearly check done this year? | क्या इस साल आपकी सालाना जाँच हुई? | या वर्षी तुमची वार्षिक पडताळणी झाली का? |
| readback | I heard: {scheme}, {state}, last received {month}. Correct? Say yes or no. | मैंने सुना: {scheme}, {state}, आख़िरी पैसा {month}। सही है? हाँ या नहीं बोलिए। | मी ऐकले: {scheme}, {state}, शेवटचे पैसे {month}. बरोबर आहे? हो किंवा नाही म्हणा. |
| demo | This is a demonstration. | यह सिर्फ़ एक demo है। | हे फक्त एक demo आहे. |
| cause1 | Your application or papers are likely incomplete. | शायद आवेदन मंज़ूर नहीं, या कागज़ अधूरे हैं। | कदाचित अर्ज मंजूर नाही, किंवा कागदपत्रे अपूर्ण आहेत. |
| action1 | Visit the Common Service Centre or tehsil office. | Common Service Centre या tehsil office जाइए। | Common Service Centre किंवा tehsil office मध्ये जा. |
| cause2 | Aadhaar likely points to an old bank account. | शायद Aadhaar पुराने bank खाते से जुड़ा है। | कदाचित Aadhaar जुन्या bank खात्याशी जोडलेले आहे. |
| action2 | Ask your bank to link Aadhaar again. | bank से Aadhaar दोबारा जोड़ने को कहिए। | bank ला Aadhaar पुन्हा जोडायला सांगा. |
| cause3 | Your life certificate has likely lapsed. | शायद आपका जीवन प्रमाण पत्र पुराना हो गया है। | कदाचित तुमचा हयातीचा दाखला जुना झाला आहे. |
| action3 | Submit it at your bank or Common Service Centre. | इसे bank या Common Service Centre में जमा कीजिए। | तो bank किंवा Common Service Centre मध्ये द्या. |
| cause4 | Your name likely differs on Aadhaar and bank. | शायद Aadhaar और bank में नाम अलग है। | कदाचित Aadhaar आणि bank मधील नाव वेगळे आहे. |
| action4 | Ask your bank to correct your name. | bank जाकर नाम ठीक करवाइए। | bank मध्ये जाऊन नाव दुरुस्त करा. |
| cause5 | I cannot be sure. | यह पक्का कहना मुश्किल है। | नक्की सांगता येत नाही. |
| offerComplaint | Shall I write a complaint? | क्या मैं शिकायत लिखूँ? | मी तक्रार लिहू का? |
| confirmSend | Should I send it? Yes or no? | क्या इसे भेज दूँ? हाँ या नहीं? | हे पाठवू का? हो की नाही? |
| sent | Sent. Your number is {ref}. | भेज दिया। आपका नंबर {ref} है। | पाठवले. तुमचा क्रमांक {ref} आहे. |
| followUp | I will call you in a week. I will ask if money came. | एक हफ़्ते बाद फ़ोन करेंगे। पूछेंगे कि पैसा आया या नहीं। | एका आठवड्याने फोन करू. पैसे आले का ते विचारू. |
| helper | Connecting you to a helper at your nearest Common Service Centre. | पास के Common Service Centre के सहायक से जोड़ रहे हैं। | जवळच्या Common Service Centre मधील मदतनीसाशी जोडत आहोत. |
| silence | I could not hear you. Please speak louder. | आवाज़ नहीं आई। ज़ोर से बोलिए। | आवाज ऐकू आला नाही. मोठ्याने बोला. |
| noise | There is a lot of noise. Please move somewhere quieter. | बहुत शोर है। शांत जगह पर जाइए। | खूप गोंधळ आहे. शांत ठिकाणी जा. |
| askLang | Hindi or Marathi? | Hindi या Marathi? | Hindi की Marathi? |

Provide a "never received" variant of readback. Add a test that checks each sentence is under 15 words, after filling placeholders.

## 12. Demo mode

A panel (toggle on the screen, on by default with `?demo=1`) with buttons that inject simulated speech results into the same pipeline as real speech: transcript, confidence and language. It must work with no microphone and no recognition support.

Include: scripted answers per state in hi, mr and en; a "play whole script" button; and buttons for silence, noise (0.2), medium confidence (0.55), mixed-language sentence, misheard scheme, "helper", mic denied and lookup failure. A mute option lets tests run without audio.

## 13. Tests and acceptance criteria

Automated:
- Unit: every cause rule, rule precedence (e.g. bank changed AND stopped in October gives rule 2), all five profiles, lookup unavailable, fuzzy match limits, yes/no/don't-know in three languages, language detection including mixed sentences, month maths, 12-digit redaction, grievance has exactly three sentences, line length.
- Engine: every row of the error ladder ends in keypad or S10; a randomised event test proves no loop runs beyond the retry caps.
- E2E (Playwright, mock speech): `tests/scripts/en.ts`, `hi.ts`, `mr.ts`, each running profile P1 from S0 to S9; plus keypad-only completion, mic-denied path, helper from several states, and S9 "no" to S10.

Done means all of the above pass, production build succeeds, no console errors, and the deployed HTTPS URL works.

Also write `MANUAL_TEST.md`: real-mic checklist for Chrome desktop and Android, three languages, noisy room, slow speaker, loudspeaker barge-in, missing Marathi voice.

## 14. Credentials and deployment

Needed for this build: **none**. Run locally with `npm install` and `npm run dev`.

Deployment: configure for Vercel (primary) with a Netlify alternative. Prepare everything, then stop and give me exact click-by-click or command steps for signing in to GitHub and the host. I do the sign-in myself. Never ask me to paste a password or token into chat. Add a CI workflow that runs typecheck, lint, unit tests and build.

If any credential ever becomes necessary, ask in this format and wait:

| What | Why it is needed | Where I get it | Env variable | Where to put it | Cost / free tier | What works without it |

Secrets go only in an untracked `.env.local` or the host's secret settings, with names listed in `.env.example`. Anything prefixed `VITE_` is public in the browser, so never put a secret there.

## 15. Phases

0. Plan, `AGENTS.md`, task list. **STOP for approval.**
1. Scaffold, engine, cause rules, seeds, unit tests.
2. NLU, strings, language detection, tests.
3. Speech adapters, mock adapters, error ladder, barge-in.
4. UI, keypad mode, debug panel, accessibility.
5. Demo mode, three conversation scripts, E2E tests, browser verification with screenshots.
6. Docs (`README.md`, `ARCHITECTURE.md` with a state diagram, `DECISIONS.md`, `MANUAL_TEST.md`), CI, deploy config. **STOP for my deploy sign-in.**

## 16. Out of scope (document as future work, do not build)

Telephony or missed-call callback, real government lookups, real grievance submission, SMS, accounts, database, server, LLM or cloud speech providers, real scheduled callbacks.

## 17. Final report

Give me: the live URL or the exact remaining deploy steps, how to demo in 3 minutes, test results with real numbers, known limitations, every decision in `DECISIONS.md`, and the list of strings awaiting native-speaker review.

Start now with Phase 0.
