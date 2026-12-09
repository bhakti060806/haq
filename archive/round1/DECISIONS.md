# Design Decisions (`DECISIONS.md`)

1. **Confidence `0` vs `< 0.4` (noise):**
   - *Ambiguity:* Section 4 notes Web Speech can report `0`, `null`, or missing confidence (treat as `"medium"`), whereas Section 9 sets `< 0.4` as noise.
   - *Decision:* Treat `null`, `undefined`, `NaN`, and exact `0` as `"medium"` (confirm before acting), while `0 < confidence < 0.4` (such as simulated `0.2`) triggers the noise ladder.

2. **S4 one-time demonstration line:**
   - *Decision:* `"This is a demonstration."` (`demo`) is spoken once per session on first entry to `S4_CHECKING` (`hasSpokenDemo` flag).

3. **S7 complaint recording in keypad mode:**
   - *Decision:* When in `S7_RECORD` with keypad mode active, offer `"Send without recording"` (`KEYPAD_SKIP_RECORDING`) to move straight to `S8_READBACK` with an empty `"In your words"` section.

4. **Deterministic reference IDs (`HQ-2026-XXXX`):**
   - *Decision:* Generate the 4-digit suffix using the engine's injected `random()` source so unit and E2E tests are deterministic.

5. **Echo barge-in discrimination (`isEchoTranscript`):**
   - *Decision:* Require at least 4 tokens and `>= 50%` coverage of Haq's currently spoken tokens (or exact match) before discarding a transcript as speaker echo. This prevents short valid answers like `"widow pension"` from being discarded when Haq asked `"Which pension? Old-age, widow, or disability?"`.

6. **Language detection marker `"में"`:**
   - *Decision:* Exclude `"में"` from `HINDI_MARKERS` (following Section 8's explicit marker list) so mixed sentences like `"pension आला नाही, bank में problem है"` resolve cleanly to `"mr-IN"` (`आला`, `नाही` vs `है`) instead of tying.

7. **Grievance 3-sentence template punctuation:**
   - *Decision:* Strip trailing sentence punctuation from `{cause}` when formatting `grievanceLine3Restore` / `grievanceLine3Start` so every generated grievance in EN, HI, and MR has strictly 3 sentences, each under 15 words.

8. **Self-hosted Devanagari font:**
   - *Decision:* Bundle `@fontsource/noto-sans-devanagari` (400/600/700) via Vite rather than fetching from external CDNs so Devanagari renders offline and over strict CSP.

9. **Local vs CI Playwright browser binary:**
   - *Decision:* Use `channel: "chrome"` locally when `CI` is unset and default Playwright bundled Chromium in CI, avoiding network download issues in restricted environments while remaining standard in GitHub Actions.
