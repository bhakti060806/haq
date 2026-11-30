# AGENTS.md — Working Guidelines for Haq

Haq is a browser-based, voice-first pension helper prototype using mocked data only. No backend, no database, no analytics, and no real telephony or government lookups.

## Non-Negotiables

- **Mocked data only.** No real Aadhaar, bank, or personal data. No analytics.
- **Always hedge causes** (`"likely"`, `"शायद"`, `"शक्यता आहे"` / `"कदाचित"`). Never say `"definitely"`.
- **Never guess.** If unsure, confirm; if still unsure, hand over to a human.
- **Exactly ONE next action.** One question per turn.
- **Sentence length & plain language:** Every sentence Haq says must be under 15 words, plain, with no jargon except `"Aadhaar"`.
- **Explicit consent before sending:** Nothing is sent without an explicit yes (high-confidence speech `>= 0.7` or a tapped button).
- **Voice-optional parity:** Every action is reachable without voice (keypad mode + large buttons).
- **No infinite loops:** Every retry path terminates in keypad mode or human handover (`S10`).
- **No secrets:** No secrets, API keys, or real-looking placeholder credentials in the repo or frontend code.

## Engineering & Architecture Rules

- **Strict layer boundaries (dependencies point inward only):**
  - `src/engine/` — pure TypeScript only (no React, DOM, `window`, `localStorage`, or Web Speech API imports). Model as a pure reducer: `(context, event) -> { context, effects[] }` with injected clock and random source.
  - `src/nlu/` — normalisation, lexicons, intent/slot parsing, fuzzy match, language detection (pure TypeScript).
  - `src/speech/` — `Stt` and `Tts` interfaces, Web Speech adapters, mock adapters, barge-in controller.
  - `src/data/` — seed profiles, mock lookup, mock grievance and helper services.
  - `src/strings/` — `en.ts`, `hi.ts`, `mr.ts` sharing one strict TypeScript key interface. Mark every Hindi and Marathi string with `// TODO(native-review)`. No user-facing text hard-coded elsewhere.
  - `src/ui/` — React components, keypad mode, demo panel, debug panel, plain CSS with variables, self-hosted Noto Sans Devanagari font.
  - `src/config.ts` — thresholds, timeouts, `DEMO_TODAY = "2026-11-30"`. All month math uses `DEMO_TODAY`, never `new Date()` directly.
- **Privacy & Redaction:** Redact any run of 12 digits (spaces allowed, Latin `0-9` or Devanagari `०-९`) from all transcripts, logs, and `localStorage` before storing or displaying.
- **Testing & Quality:** Never weaken, skip, or delete a test to make it pass. Fix the code, or stop and explain why the test is wrong.
- **Ambiguities:** Do not invent government facts, phone numbers, or statistics. Pick the safest option and log it in `DECISIONS.md`.
- **Browser & Mic Verification:** Verify UI in headless/real browser with screenshots. Never report a real microphone test as passed (the user performs real-mic verification).

## Project Commands

> Commands are configured in `package.json` during Phase 1.

- `npm install` — Install dependencies
- `npm run dev` — Start local Vite development server
- `npm run build` — Build production static bundle
- `npm run preview` — Preview production build locally
- `npm run typecheck` — Run strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — Run ESLint across `src/` and `tests/`
- `npm run test` — Run Vitest unit & engine tests (`vitest run`)
- `npm run test:e2e` — Run Playwright end-to-end tests (`playwright test`)
- `npm run check` — Run `typecheck`, `lint`, and `test` sequentially
