# Product Requirements Document (PRD): Haq — Last-Mile Pension Unblocker

## 1. Executive Summary & Vision
**Haq** eliminates the blind, costly guesswork rural and peri-urban Indian pensioners face when monthly social security payments silently stall. Rather than acting as an inbound FAQ call center, Haq provides a zero-literacy vernacular phone triage that determines whether a payment broke at the **Bank Branch** or the **Common Service Centre (CSC / *Maha e-Seva Kendra*)**, sends a written 6-line Marathi SMS slip to remove bank-counter friction, routes complex paperwork to fee-incentivized CSC operators, and verifies actual payment recovery via an automated Day-7 callback.

## 2. Target Users & Ecosystem Incentives

| Persona | Profile & Constraints | Pain Point | Core Value from Haq |
| :--- | :--- | :--- | :--- |
| **Primary User: Beneficiary / Family** | Elderly citizens (65+), widows, and persons with disabilities in rural/peri-urban Maharashtra; low textual literacy; basic keypad phone or shared family smartphone. | Pension stalls without explanation; loses ₹300–₹600 in daily wages and bus fare per wasted trip; cannot articulate technical DBT terms to bank clerks. | Free missed-call callback in Marathi/Hindi; single clear destination; written Marathi SMS slip to hand over at the counter; automated Day-7 check-in. |
| **Secondary User: CSC / Maha e-Seva Operator (VLE)** | Village-level micro-entrepreneur operating a local CSC shop; paid ₹30–₹50 per completed portal/biometric transaction, ₹0 for unpaid phone troubleshooting. | Spends 20+ minutes deciphering confused walk-ins who arrive without required documents or with bank-side issues the CSC cannot fix. | Receives pre-qualified, document-ready walk-ins; 1-click copy-ready *Aaple Sarkar* / CPGRAMS grievance drafts; earns standard service fees in 3–5 minutes. |
| **Tertiary User: Block Officer / Grassroots NGO** | Taluka social welfare officers, Lead District Managers (LDMs), and senior-citizen NGOs. | Lacks real-time visibility when a regional bank merger or portal glitch stalls hundreds of pensioners simultaneously. | Block & Bank Cluster Alert Map ("Stuck Map") highlighting systemic bottlenecks by bank branch and taluka. |

## 3. Core Functional Requirements

### 3.1 Surface 1: Vernacular Voice Agent & Dual-Mode Triage
- **FR-1.1 Missed-Call Callback & Language Toggle:** Incoming missed call disconnects at ₹0 cost to caller and triggers an outbound voice call within 5 seconds in **Marathi** (default) with voice/DTMF option for **Hindi**. Also provide a **Browser WebRTC / Mic Demo Mode** for reliable stage demonstrations.
- **FR-1.2 Anti-Scam & Shared-Phone Privacy Gate:**
  - Opens with an explicit anti-scam notice: *"Haq never asks for OTPs, bank PINs, or Aadhaar numbers."*
  - Asks whether the beneficiary is present and speakerphone is off. If privacy is not confirmed, switches session to `SMS_ONLY` mode (suppresses personal/financial details from TTS).
- **FR-1.3 Dual-Mode Status Discovery:**
  - **Mode A — Sandbox Registry Lookup (Primary):** Attempts to match the caller via incoming phone number or spoken 6-digit PPO/Application ID against the simulated SJSA/PFMS sandbox registry. When matched, translates the simulated error code into hedged Marathi advice and tags the ticket `SANDBOX_REGISTRY_MATCH`.
  - **Mode B — Evidence-First Symptom Triage (Automatic Fallback):** If no sandbox record matches, runs a dynamic conversational profile extractor over 5 diagnostic questions (scheme, stalled duration, bank name + PSU bank merger check, recent bank account/scheme changes, last annual life certificate date) and tags the ticket `SYMPTOM_TRIAGE_FALLBACK`.
- **FR-1.4 Deterministic Diagnostic Routing & OOD Escalation:**
  - Classifies cases into one of four actionable failure modes (`NPCI_MAPPER_INACTIVE`, `MERGER_IFSC_OR_DORMANT`, `LIFE_CERT_LAPSED`, `SANCTION_OR_UDID_HOLD`) or flags `LOW_CONFIDENCE / OOD_ESCALATE` when dialect ambiguity or unmapped administrative holds occur.
  - Outputs hedged phrasing (*"Likely cause"*) and routes to **either** `BANK` **or** `CSC`.

### 3.2 Surface 2: Automated 6-Line Marathi SMS Slip
- **FR-2.1 Instant Post-Call Dispatch:** Sends a Unicode Marathi SMS within 5 seconds of hang-up containing:
  1. `Case ID` (e.g., `HQ-1042`) & Scheme Name
  2. `Shakya Karan` (Hedged likely cause)
  3. `Kuthe Jave` (Single destination: specific Bank Branch *or* CSC Kendra)
  4. `Kay Nyave` (Exact documents to carry: Passbook, Aadhaar card, linked mobile, PPO ref)
  5. `Counter Sathi` (1-line technical instruction written for the bank clerk or CSC operator)
  6. `Callback Date` (Day 7 verification date)
- **FR-2.2 Zero-PII Masking:** SMS text must never include Aadhaar digits or full bank account numbers.

### 3.3 Surface 3: CSC / Maha e-Seva Operator Web Dashboard
- **FR-3.1 Sandbox Transparency Header:** Displays an explicit status indicator (`Data Mode: SJSA / PFMS Sandbox Adapter`) alongside live metrics (`Total Triaged`, `Wasted Trips Avoided`, `Verified Resolved`).
- **FR-3.2 Systemic "Stuck Map" Alert Banner:** Automatically detects clusters where multiple open cases share the same bank branch or taluka (e.g., bank-merger IFSC failures) and surfaces an actionable alert banner at the top of the dashboard.
- **FR-3.3 Realtime Case Queue:** Live-updating table showing `Case ID`, `Masked Phone`, `Resolution Source (Registry vs. Symptom)`, `Scheme & Stalled Months`, `Diagnosed Cause`, `Confidence Badge (HIGH / LOW)`, `Destination (BANK / CSC)`, `Status`, and `Day-7 Action`.
- **FR-3.4 Case Detail Drawer & Operator Tools:**
  - Displays structured caller profile, Marathi call transcript, and exact SMS slip sent.
  - **1-Click Official Portal Launchers:** Opens `sas.mahait.org`, `aaplesarkar.mahaonline.gov.in`, and `pfms.nic.in` in new tabs for assisted human verification.
  - **1-Click Pre-Filled Grievance Generator:** Converts spoken Marathi symptom history into formal administrative complaint text (Marathi & English) pre-populated with scheme codes and tracking fields for one-click copy into *Aaple Sarkar* or *CPGRAMS*.
  - **Status, Receipt & Ground-Truth Logger:** Lets the operator update ticket status, record the official government acknowledgment receipt number (triggering an SMS confirmation to the beneficiary), and log the `Verified Actual Root Cause` to build labeled ground-truth data.
- **FR-3.5 Automated Day-7 Verification Callback:**
  - Includes an interactive **"Run Day-7 Callback"** control on each ticket for live demo execution (plus scheduled background logic).
  - Asks the beneficiary *"Did your pension arrive?"*: `Yes` marks the ticket `VERIFIED_RESOLVED`; `No` auto-escalates `BANK` cases into `CSC_PRIORITY_ESCALATED` for formal portal grievance filing.

## 4. Architecture & Database Design Mandate
*(Note to Claude Code: Do NOT expect a pre-written SQL schema here. Inspect the existing Round 1 codebase first, then design and propose the clean system architecture, folder structure, and database schema—covering the simulated SJSA/PFMS sandbox registry, call sessions, CSC tickets, operator audit logs, and Day-7 callbacks—for developer sign-off before coding.)*