# Haq — Voice-First Pension Helper (Browser Prototype)

**Important:** This is a **browser-based prototype using mocked data only**. It does **not** connect to government pension portals, real Aadhaar/bank databases, telephony/missed-call systems, SMS, or analytics. Do not enter real Aadhaar, bank account, or personal details.

## What Haq Does

An elderly person or widow in rural India often faces stopped or missing pension payments without knowing why. Haq demonstrates a calm, spoken conversation in **Hindi (`hi-IN`)**, **Marathi (`mr-IN`)**, and **English (`en-IN`)**:

1. Greets in Hindi and adapts to the user's spoken or selected language.
2. Asks one plain question per turn (all sentences under 15 words).
3. Reads back confirmed details (`scheme`, `state`, `last month`) and supports targeted correction.
4. Runs a simulated check (`S4`) against 5 fictional seed profiles (`P1`–`P5`).
5. Explains the **likely** hedged cause (`S5`) and gives **one** concrete next action (`S6`).
6. Offers to capture a short complaint (`S7`), builds a 3-sentence bilingual summary (`S8`), and asks explicit confirmation before generating a mock reference (`HQ-2026-XXXX`).
7. Supports simulated 1-week follow-up (`S9`), full voice-optional **Keypad / Button mode**, and one-tap **Human Helper (`S10`)** handover (`1800-000-0000 (DEMO)`).

## Quick Start

```bash
npm install
npm run dev
```

Open `http://localhost:5173/?demo=1` to open with the **Demo Mode** panel visible (or tap the **Haq** logo 5 times on the main screen).

## Project Scripts

- `npm run dev` — Start local Vite dev server
- `npm run build` — Typecheck and build static bundle into `dist/`
- `npm run preview` — Preview production build locally
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run lint` — ESLint check across `src/` and `tests/`
- `npm run test` — Run Vitest unit & engine tests
- `npm run test:e2e` — Run Playwright end-to-end tests
- `npm run check` — Run `typecheck`, `lint`, and `test` sequentially

## 3-Minute Demo Walkthrough

1. Open `/?demo=1`.
2. Keep Profile on **Auto-match** (or pick `P1`–`P5`).
3. Click **Start / शुरू करें** (required user gesture for browser speech output), or click **Play whole script (P1)** in the Demo panel.
4. Show **Action Card (`S6`)** (hedged cause + single next action in large 36px+ text).
5. Show **Grievance Readback (`S8`)** (3 sentences in user's language + English + redacted user words).
6. Click **Simulate one week later** (`S9`), then **No** to demonstrate handover to Common Service Centre (`S10`).
7. Toggle **Button mode** (`Keypad`) or inject **Noise (0.2)** / **Mic denied** to show graceful non-voice fallback.

## Out of Scope (Future Production Work)

- Telephony / IVR / missed-call callback on feature phones
- Authorised government pension API integrations
- Real grievance submission, SMS receipts, and scheduled weekly callbacks
- Server-side database, user accounts, and cloud ASR/TTS providers

## Deployment

Configured as a static site for **Vercel** (`vercel.json`, primary) and **Netlify** (`netlify.toml`, alternative). HTTPS is required by Chrome for microphone access (`Web Speech API` / `getUserMedia`).
