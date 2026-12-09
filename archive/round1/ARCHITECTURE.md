# Architecture

## Layer Boundaries (Dependencies Point Inward Only)

```
ui/ ──▶ speech/, nlu/, data/, strings/, engine/, config.ts
speech/ ──▶ nlu/redact, strings/format, engine/types, config.ts
nlu/ ──▶ engine/rules, engine/types, config.ts
data/ ──▶ nlu/redact, strings/format, strings/types, engine/reducer, engine/types
engine/ ──▶ config.ts, strings/types.ts (type-only)
```

- `src/engine/` is **pure TypeScript** (enforced via ESLint `no-restricted-imports` and `no-restricted-globals`). It never imports React, DOM globals, `localStorage`, or Web Speech APIs.
- Modeled as a deterministic pure reducer: `reduceEngine(context, event, deps) -> { context, effects[] }` with injected `now()` and `random()`.
- All month calculations reference `DEMO_TODAY = "2026-11-30"` in `src/config.ts`.

## Conversation State Machine

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> S0_GREETING: START
    S0_GREETING --> S1_PROBLEM: SPEAK_COMPLETED
    S1_PROBLEM --> S2_COLLECT: missing slots
    S1_PROBLEM --> S3_READBACK: all slots present
    S2_COLLECT --> S2_COLLECT: next missing slot
    S2_COLLECT --> S3_READBACK: all slots filled
    S3_READBACK --> S4_CHECKING: yes (high conf / button)
    S3_READBACK --> S3_FIX_SELECT: no (< 3 corrections)
    S3_READBACK --> S10_HELPER: no (3rd correction)
    S3_FIX_SELECT --> S3_FIX_VALUE: pick scheme/state/month
    S3_FIX_VALUE --> S3_READBACK: updated
    S4_CHECKING --> S5_CAUSE: LOOKUP_COMPLETED
    S5_CAUSE --> S6_ACTION: rule 1..4
    S5_CAUSE --> S10_HELPER: rule 5
    S6_ACTION --> S7_OFFER: SPEAK_COMPLETED
    S7_OFFER --> S7_RECORD: yes
    S7_OFFER --> S9_FOLLOWUP: no
    S7_RECORD --> S8_READBACK: RECORDING_COMPLETED / skip
    S8_READBACK --> S9_FOLLOWUP: yes -> SAVE_CASE (HQ-2026-XXXX)
    S8_READBACK --> S7_RECORD: 1st no (re-record once)
    S8_READBACK --> S10_HELPER: 2nd no
    S9_FOLLOWUP --> S9_WEEK_LATER: SIMULATE_WEEK_LATER
    S9_WEEK_LATER --> S9_CLOSED: yes
    S9_WEEK_LATER --> S10_HELPER: no
    S10_HELPER --> [*]: 1800-000-0000 (DEMO)
```

- **KEYPAD overlay:** Any retry exhaustion (3 silences, 2 noises, 3 accent failures, 4 mixed failures), mic denial/network error, or manual toggle enables `keypadMode: true` over the active state without losing collected answers.
- **Global intents:** `helper` (`S10_HELPER`), `repeat`, and `change_lang` work in every active state, including during `S7_RECORD`.

## Cause Rules & Lookup Fallback

`evaluateCauseRules` in `src/engine/rules.ts` applies first-match-wins rules (`1..5`) and returns `{ ruleId, evidence[], lookupAvailable }`. When lookup is unavailable (simulated failure, missing record, or profile mismatch), only user-answer rules (`2` and `3`) run, falling back to rule `5` (`S10_HELPER`) without fabricating status.

## Privacy & Redaction

`redactTwelveDigits` strips any run of 12 digits (Latin `0-9` or Devanagari `०-९`, spaces/hyphens allowed) in STT interim/final results, NLU parsing, grievance `"In your words"`, and `localStorage` persistence (`haq_demo_case_v1`).
