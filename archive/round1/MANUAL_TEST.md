# Manual Real-Microphone Test Checklist (`MANUAL_TEST.md`)

> Automated tests use `MockStt` / `MockTts`. Real-microphone verification must be performed by a human on real Chrome desktop and Android over **HTTPS** (or `localhost`).

## Pre-Checks

- [ ] Open the deployed **HTTPS** URL (Chrome blocks `SpeechRecognition` and `getUserMedia` on plain HTTP except `localhost`).
- [ ] Confirm `"DEMO - not a government service"` banner and privacy notice are visible on the start screen.
- [ ] Confirm **Noto Sans Devanagari** renders cleanly (no tofu boxes or broken matras in Hindi/Marathi).
- [ ] Do **not** speak real Aadhaar or bank numbers during testing; if testing redaction, speak fake test digits (e.g. `1234 5678 9012`) and verify `[REDACTED-12-DIGITS]` appears in the transcript.

## 1. Chrome Desktop (`hi-IN`, `mr-IN`, `en-IN`)

- [ ] **Start gesture:** Tap **Start / शुरू करें**. Confirm S0 Hindi greeting plays at rate `0.85` and mic moves to listening state after TTS ends.
- [ ] **Hindi (`hi-IN`):** Speak `"मेरी विधवा पेंशन महाराष्ट्र में दो महीने से नहीं आई"` -> verify Haq switches/stays in Hindi, asks missing questions (`bank/SIM`, `yearly check`), reads back `September`, runs checking, shows hedged cause + 1 action (`>= 36px`), records complaint (`30s` countdown), shows 3-sentence bilingual grievance, and generates `HQ-2026-XXXX`.
- [ ] **Marathi (`mr-IN`):** Tap `मराठी` (or speak Marathi) -> check Debug panel `voiceInUse`:
  - If OS lacks an `mr-IN` voice, confirm Debug panel notes `fallbackNote: "mr-to-hi"` and Haq speaks using a `hi-IN` voice without stalling.
- [ ] **English (`en-IN`):** Complete P1 flow in Indian English (`widow pension`, `Maharashtra`, `two months`).

## 2. Chrome Android (360px Mobile Viewport)

- [ ] Verify no horizontal scrolling at `360px` width.
- [ ] Verify **Mic**, **Repeat**, and **Talk to a person** buttons are reachable without awkward scrolling and have large (`>= 72px`) touch targets.
- [ ] Verify soft/slow speaker pauses (~1.5s pause mid-sentence) do not cut off too early (2s quiet finaliser).
- [ ] Verify 6-second silence triggers `"I could not hear you. Please speak louder."`, and 3 silences transition cleanly to **Button mode** (`Keypad`).

## 3. Noisy Room & Barge-In

- [ ] **Noisy room:** Test in background chatter; verify low confidence (`< 0.4`) triggers noise prompt and transitions to **Button mode** after 2 failures, and medium confidence (`0.4–0.69` or `0`/`null`) asks `"Did you mean ...? Yes or no."`.
- [ ] **Tap barge-in:** Tap the **Mic** button while Haq is speaking -> confirm TTS stops immediately and mic starts listening.
- [ ] **Loudspeaker barge-in toggle:** Turn **Auto interrupt (mic)** ON, play on loudspeaker -> verify Haq does not self-trigger endlessly; turn toggle OFF on loudspeaker devices if echo occurs.

## 4. Permission Denied & Offline

- [ ] Deny microphone permission in Chrome site settings -> confirm plain message appears and **Button mode** allows completing the full flow to `S9`/`S10`.
- [ ] Disable network / go offline -> trigger mic -> confirm `network` error switches cleanly to **Button mode** without an infinite restart loop.
