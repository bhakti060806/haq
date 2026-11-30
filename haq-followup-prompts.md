# Haq: follow-up prompts for Antigravity

Use these after the master prompt, one at a time, when each is relevant.

## A. Approve the plan (after Phase 0)

```
Before I approve, show me a table mapping every section of the master prompt to the files and tests that will cover it. List anything you plan to simplify or skip, and any ambiguity you found. Do not write code yet.
```

Then:

```
Plan approved. Build phases 1 to 5 without stopping between them, following AGENTS.md. After each phase run typecheck, lint and tests, and report real results. Stop only for a credential, a deploy sign-in, or a decision that cannot be undone.
```

## B. Adversarial QA (after Phase 5)

```
Act as a hostile QA engineer. Do not trust earlier reports. Try to break Haq: silence at every state, noise twice, confidence exactly 0.4 and 0.7, confidence 0 or missing, "haan nahi" in one answer, "पता नहीं", "में" mistaken for May, "UP" fuzzy matches, language flipping mid-conversation, tapping buttons while Haq speaks, double-tapping the mic, helper during the 30-second recording, refresh mid-flow, no Marathi voice, offline, mic permission revoked mid-session. Write a failing test for each bug first, then fix it. Report a table: scenario, expected, actual, fixed or not.
```

## C. Elderly-user UI review

```
Review the UI as a 70-year-old widow with low literacy using a cheap Android phone in sunlight. Check at 360px wide and on a large screen. Verify text of at least 28px, targets of at least 72px, contrast, no state shown by colour alone, no scrolling needed to reach mic, Repeat or Talk to a person, and a keypad-only run to the end. Fix the problems and show before and after screenshots.
```

## D. Real microphone bug report (fill in after your own test)

```
Real-mic test result.
Device and browser:
Language:
State (from debug panel):
What I said:
What Haq heard (transcript and confidence):
What Haq did:
What it should have done:
Find the root cause, add a failing test with this transcript, fix it without weakening any safety rule, and rerun all tests.
```

## E. Native-speaker review

```
Export all strings to review/strings.csv with columns: key, English, Hindi, Marathi, where it is spoken, reviewer correction, approved (yes/no). Add a script that imports corrections back. Remove a TODO(native-review) marker only for rows marked approved.
```

## F. Deploy (Phase 6)

```
Complete Phase 6. Run the full test suite and production build. Then give me numbered steps to create the GitHub repository, push, and deploy on Vercel, saying exactly which steps are mine. After I send you the URL, run the demo-mode flow against it and check HTTPS, the mic permission prompt, fonts and console errors.
```

## G. Later only: real phone calls and database

Do not use this until the browser prototype has been tested with real users.

```
Plan Phase 2 of Haq. Do not write code yet. Design: phone call and missed-call callback, a server holding the same engine, a swappable speech provider behind the existing Stt and Tts interfaces, a database for cases and follow-ups, a weekly callback job, and a helper dashboard for Common Service Centre staff. Cover consent, data minimisation, retention, encryption, access control, audit logs and applicable Indian data-protection and Aadhaar rules, flagging what needs legal review. No government lookup unless an official, authorised channel is confirmed.

Compare providers using current official documentation, with cost. Then ask me for credentials in a table with: what, why, where to get it, env variable, where to store it, cost, and what works in mock mode without it. Expect at least:
1. Telephony provider (account ID, API key, token, phone number)
2. Speech and language provider for hi, mr and en (API key and any user or project ID)
3. Database (connection URL, or project URL and server key)
4. Hosting for the server and scheduled jobs
Never ask me to paste secrets into chat. Create .env.example, tell me which local or host secret setting to use, and keep mock mode working for every missing credential. Wait for my approval.
```
