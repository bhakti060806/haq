# CLAUDE.md — Haq Project Context & Engineering Constitution

## Project Identity
**Haq** ("Why hasn't my pension come?") is a stateful, vernacular **last-mile pension unblocker** for rural and peri-urban India (beachhead: Maharashtra Social Justice & Special Assistance [SJSA] pensions)—NOT an inbound FAQ helpline like Aaple Sarkar's `1800 120 8040`.
- **Core Loop:** Zero-cost missed call -> Marathi/Hindi voice triage -> 6-line Marathi SMS "Bank & CSC Slip" -> CSC / *Maha e-Seva Kendra* operator dashboard -> Day-7 verification callback.
- **Full Specs:** See `docs/PRD.md`, `docs/RESEARCH_NOTEBOOK.md`, and `docs/FINALE_DEMO.md`.

## Immediate First Task (Do This Before Writing Code)
1. Inspect the existing Round 1 repository files, dependencies, and branch state.
2. Design the complete system architecture, folder structure, and database schema yourself (covering the simulated **SJSA / PFMS Sandbox Registry**, live call sessions, CSC operator tickets, ground-truth logging, and Day-7 callback states).
3. Present the architecture and database schema proposal in **Plan Mode** for user approval before writing implementation code.

## Non-Negotiable Invariants
- **Hybrid Neuro-Symbolic Architecture:** Use neural AI (Indic STT/TTS + LLM entity/profile extractor + GR policy lookup + Out-of-Distribution detector) to understand unstructured Marathi/Hindi dialect. Use deterministic rule logic for final failure classification, single-destination routing (`BANK` vs `CSC`), confidence scoring (`HIGH` vs `LOW`), and SMS generation. Never let an unconstrained LLM invent government rules or promise payment.
- **Dual-Mode Status Resolution:**
  1. *Primary:* Query the simulated **SJSA / PFMS Sandbox Registry** via caller phone number or spoken 6-digit PPO/Application ref (`SANDBOX_REGISTRY_MATCH`) and translate the simulated error code into plain Marathi.
  2. *Fallback:* If no record matches (e.g., an unregistered phone calling live on stage), seamlessly run a 5-question evidence-first symptom & passbook triage (`SYMPTOM_TRIAGE_FALLBACK`).
- **Mandatory Hedging:** Every spoken and SMS diagnosis MUST hedge (`"शक्य कारण"` / `"Likely cause"`), never `"definitely"`.
- **Zero-OTP, Zero-Aadhaar, Zero-Scraping:** Never ask for, store, or display OTPs, bank PINs, full bank account numbers, or Aadhaar numbers. Never build scrapers or CAPTCHA bypasses for `sas.mahait.org`, `aaplesarkar.mahaonline.gov.in`, or `pfms.nic.in`.
- **Shared-Phone Privacy Mode:** Every call begins by confirming the beneficiary is present and speakerphone is off. If unconfirmed, suppress personal details from TTS and deliver a masked SMS slip only.

## Verification & Tooling Commands (M5 Mac / `uv`)
- Python environment & tests: `uv run pytest`
- Golden dialect evaluation suite: `uv run pytest tests/test_golden_dialects.py`
- Frontend lint/build (once Next.js dashboard is initialized): `npm run lint && npm run build`