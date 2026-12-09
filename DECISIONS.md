# Design Decisions (Finale)

Round 1 decisions live in `archive/round1/DECISIONS.md`. Carried forward: confidence `0`/missing = medium (confirm before acting); echo-discrimination thresholds; `में` excluded from Hindi markers.

1. **Same-destination multi-rule fires stay HIGH.** If RULE_01 + RULE_02 (both BANK) or RULE_03 + RULE_04 (both CSC) fire, routing is unambiguous, so the lead rule is chosen by priority `04 > 03 > 01 > 02` and confidence stays HIGH. Rules pointing to *different* destinations → RULE_05 / LOW / CSC.
2. **LOW confidence always routes to CSC** (RULE_05), per guardrail 4. Low slot confidence (< 0.6) on a trigger slot or OOD score ≥ 0.5 forces LOW.
3. **Registry record with status `OK`** falls through to symptom triage; the ticket keeps `SANDBOX_REGISTRY_MATCH` as source because the caller was identified.
4. **"Last year" life certificate = 13 months** (slot confidence 0.7): in Dec 2026 any date in 2025 is ≥ 12 months.
5. **Wasted Trips Avoided** = HIGH-confidence tickets whose single-destination slip was sent.
6. **Day-7 "No" on a BANK ticket** re-routes the ticket to CSC with status `CSC_PRIORITY_ESCALATED` (sequential, audited — not "both counters").
7. **Shared-phone SMS_ONLY slips** omit bank/branch names; cause, documents and Day-7 date remain.
8. **Contact vault.** A masked number can't be dialled, so the E.164 number is Fernet-encrypted in `contact_vault` (key `HAQ_VAULT_KEY`); never returned by the API. Without a key, an ephemeral per-process key is used (dev only).
9. **Golden suite runs the lexicon extractor** so it is deterministic and offline; the live Claude extractor test is opt-in (`uv run pytest -m llm`). The LLM path falls back to the lexicon on any error.
10. **Grievance drafts are template-rendered**, never free LLM text, so no invented rules or payment promises.
11. **Sandbox phone numbers** use the `90000xxxxx` range and are clearly synthetic.
