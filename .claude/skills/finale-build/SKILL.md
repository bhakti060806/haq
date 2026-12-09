---
name: finale-build
description: Audit Round 1 repo, propose architecture & DB schema, and build Haq's hybrid triage engine, voice/SMS loop, and CSC dashboard
disable-model-invocation: true
---

# Haq Finale Build Procedure

Execute these 4 phases in strict order. Do NOT skip Phase 1 approval:

## Phase 1: Repo Audit, Architecture & Schema Proposal (Stop for Sign-Off)
1. Inspect all existing files, folders, dependencies, and Round 1 prototypes in this repository.
2. Read `CLAUDE.md`, `docs/PRD.md`, `docs/RESEARCH_NOTEBOOK.md`, and `docs/FINALE_DEMO.md`.
3. Propose:
   - What Round 1 code to keep, refactor, or archive under `archive/round1/`.
   - The complete end-to-end system architecture and clean directory layout.
   - The complete database schema (covering the simulated SJSA/PFMS sandbox registry, call sessions, CSC operator tickets, verified ground-truth logging, and Day-7 callbacks—strictly following zero-Aadhaar/zero-OTP guardrails).
   - API contracts connecting the voice/SMS backend and the CSC Operator Dashboard.
4. **Stop and ask the user for approval** on the architecture and database schema before creating application code.

## Phase 2: Core Hybrid Engine & Evaluation Harness
1. Implement the PII redactor, dual-mode lookup + symptom profile extractor, GR policy lookup, deterministic 4-cause + OOD rule engine, and 6-line Marathi Unicode SMS formatter.
2. Build `tests/golden_cases.json` with 20 realistic Marathi, Hindi, and code-mixed villager utterances covering all 4 failure modes, PSU bank mergers, shared-phone privacy suppression, and Out-of-Distribution (OOD) unknown holds.
3. Run `uv run pytest` and verify 100% pass rate before moving to Phase 3.

## Phase 3: Voice Pipeline & SMS Dispatcher
1. Implement the missed-call/callback webhook + Pipecat/Sarvam Indic STT/TTS loop (plus Browser Mic fallback mode for stage demos) and Fast2SMS/Twilio Marathi Unicode SMS dispatch.

## Phase 4: CSC Operator Dashboard & Demo Seeding
1. Build the single-screen CSC Operator Dashboard with the `Data Mode: SJSA / PFMS Sandbox Adapter` badge, Systemic Cluster Alert Banner, realtime ticket queue, case detail drawer (1-click official portal buttons, copy-ready *Aaple Sarkar* grievance generator, and verified ground-truth logger), and interactive **Run Day-7 Callback** simulator.
2. Seed the 4 demo personas from `docs/FINALE_DEMO.md` plus ~21 district cluster records, then verify end-to-end execution.