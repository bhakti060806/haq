#### 7. `docs/FINALE_DEMO.md` (Stage Run-of-Show, Demo Personas & Jury Playbook)

```markdown
# Haq: Finale Stage Demo Run-of-Show & Jury Playbook

## 1. Pre-Seeded Demo Personas (For Sandbox Registry & Dashboard)
Seed these 4 primary personas (mapped to team/demo phone numbers + 6-digit PPO refs) plus ~21 additional synthetic district cases (including 15 cases at an *ex-Dena Bank branch in Baramati block, now Bank of Baroda, still paid against the pre-merger IFSC* to trigger the Cluster Alert Banner):

1. **Sumanbai Shinde (`PPO: 408219`)** — *Shravanbal Seva* (₹1,500/mo) -> `PFMS_NPCI_INACTIVE` -> Routes to **Bank Branch** with Marathi NPCI SMS slip.
2. **Rameshwar Kale (`PPO: 408220`)** — *Sanjay Gandhi Niradhar* (₹1,500/mo) -> `PFMS_OLD_MERGED_IFSC` (Dena -> Bank of Baroda) -> Routes to **Bank Branch** with IFSC update SMS slip.
3. **Laxmibai Pawar (`PPO: 408221`)** — *Shravanbal Seva* (₹1,500/mo) -> `SAS_LIFE_CERT_EXPIRED` -> Lands on **CSC Dashboard** for *Jeevan Pramaan* renewal.
4. **Ganesh Jadhav (`PPO: 408222`)** — *SGNAY Disability* (₹2,500/mo) -> `SAS_UDID_MISSING_2026` -> Lands on **CSC Dashboard** with pre-filled *Aaple Sarkar* complaint draft.

## 2. 4-Minute Stage Demo Script

- **0:00 – 0:40 | The Hook (Lead with the Artifact):**
  - Show the 6-line **Marathi SMS Bank Slip** on screen immediately.
  - Explain: *"A widow in rural Maharashtra doesn't lose money because she lacks an app—she loses a day's wage traveling to town only to get turned away because she doesn't know the words 'NPCI DBT mapper inactive.' Haq creates this written slip in 2 minutes over a basic phone call."*
- **0:40 – 2:10 | Live End-to-End Call (Dual-Mode Proof):**
  - Trigger a live call on stage in Marathi/Hindi (with Browser Mic fallback ready if cellular signal drops).
  - Show the **Anti-Scam & Shared-Phone Privacy Gate**, then demonstrate a live status lookup (and explain how unregistered numbers seamlessly fall back to 5-question symptom triage).
  - **Live Proof #1:** Hold up the phone as the 6-line Marathi SMS slip arrives in real time.
  - **Live Proof #2:** Switch to the **CSC Operator Dashboard** and show the newly created ticket appearing at the top of the queue.
- **2:10 – 3:15 | Closing the Loop & Systemic Cluster Alert:**
  - Open the ticket drawer, show the **1-Click Official Portal Launchers** (`sas.mahait.org`, `pfms.nic.in`), and click **"Copy Pre-Filled Aaple Sarkar Grievance"**.
  - Click **"Run Day-7 Callback"** to show Haq verifying whether money arrived and auto-escalating unresolved cases.
  - Point out the **Bank/Block Cluster Alert Banner** catching 15 stalled pensioners at one merged bank branch.
- **3:15 – 4:00 | Pilot Plan & Honest Boundaries:**
  - Outline the 30-day pilot with 2 CSC operators in Pune district (measuring wasted trips avoided, median resolution days, and dialect slot accuracy).
  - State clearly: demo records run on our **SJSA/PFMS Sandbox Adapter**, live government portals are never scraped, and CSC operator verification is the deliberate go-to-market wedge.

## 3. Tough Jury Questions & Crisp Answers
- **"Isn't this just Aaple Sarkar helpline `1800 120 8040`?"** -> `1800 120 8040` is portal website tech support; it has zero visibility into bank-side NPCI/IFSC failures, gives no written SMS slip for bank clerks, and leaves elders alone. Haq diagnoses across the government-bank boundary, arms the villager with a Marathi SMS slip, routes paperwork to a fee-incentivized CSC operator, and runs a Day-7 callback.
- **"Why would a CSC operator use this?"** -> VLEs earn ₹30–₹50 per completed transaction, not ₹0 for 20 minutes of unpaid walk-in troubleshooting. Haq sends pre-qualified, document-ready customers with 1-click copy-ready grievance text.
- **"Where is the AI vs. deterministic rules?"** -> Hybrid neuro-symbolic: Indic STT + LLM extracts structured beneficiary profiles from unstructured Marathi/Hindi speech, queries latest GR rules, and detects out-of-distribution cases, while deterministic guardrails enforce hedging, privacy, and single-counter routing.
- **"How do you handle OTPs and Aadhaar security?"** -> Haq is 100% zero-OTP and zero-Aadhaar. All biometric/OTP verification stays inside official bank branches and certified CSC portals at the last mile.