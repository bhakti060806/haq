# Haq: Domain Research, Policy Rules & Reference Stack

## 1. Empirical & Market Validation
- **National Scale (2026 Policy Context):** Under the revamped National Social Assistance Programme (**Pradhan Mantri Samajik Sahayata Yojana / PMSSY**, ₹53,428 Cr outlay for 2026–2031), **3.20 crore** elderly, widow, and disabled citizens receive pensions; lowering the disability threshold from 80% to 40% expanded disability coverage from 8.33 lakh to **27.48 lakh** beneficiaries.
- **Maharashtra Beachhead:** Maharashtra's SJSA department administers state pensions to **35–40 lakh** beneficiaries primarily under *Sanjay Gandhi Niradhar Anudan Yojana* and *Shravanbal Seva Rajya Nivruttivetan Yojana*.
- **Last-Mile Supply Gap:** India has **5.34 lakh+ CSCs** (1.83 lakh+ in Maharashtra), yet DARPG CPGRAMS data shows CSC VLEs file fewer than 9,000 grievances/month nationwide while 2.13 lakh+ state grievances sit pending—because messy walk-in troubleshooting is unpaid.
- **Published Research Findings:**
  1. **Gram Vaani / Azim Premji Study:** **55% of DBT welfare complaints** stem from back-end plumbing breakdowns (Aadhaar-bank mapper de-seeding, name mismatches, dormant accounts) where citizens receive zero explanation.
  2. **Dvara Research (DBT Exclusion Studies):** Silent payment failures shift financial and travel burdens onto elderly/disabled citizens via lost daily wages; written counter instructions reduce arbitrary turn-aways by clerks.
  3. **CPENGRAMS Parliamentary Review:** ~20% of pension grievances breach the 60-day resolution window due to misrouted complaints and missing diagnostics.

## 2. Differentiation Against Existing Solutions
- **vs. Aaple Sarkar Call Center (`1800 120 8040`) & Elderline (`14567`):** Official helplines are stateless inbound helpdesks built for portal/website tech support. They cannot diagnose bank-side NPCI/IFSC failures, send no written slip for bank clerks, and do not coordinate local CSC operators or run Day-7 verification callbacks.
- **vs. CPGRAMS "Samadhan Didi" & PFRDA "Pension Sahayak":** Focus purely on logging complaints into government portals rather than separating bank-branch fixes from portal fixes before travel.
- **vs. Haqdarshak & Indus Action:** Focus primarily on initial scheme discovery and enrollment ("getting approved"), whereas Haq solves post-approval monthly DBT payment stalls.

## 3. Maharashtra SJSA Scheme Rules & Deterministic Diagnostic Matrix

### Target Schemes
1. **Sanjay Gandhi Niradhar Anudan Yojana (SGNAY):** Destitute persons aged 18–65, widows, orphans, or persons with disabilities; **₹1,500/month** general, **₹2,500/month** for eligible disabled beneficiaries (GR 15 Sep 2025). **Per GR dated 27 March 2026, a valid UDID card is mandatory for disabled beneficiaries to receive ₹2,500/month.**
2. **Shravanbal Seva Rajya Nivruttivetan Yojana:** Destitute senior citizens aged **65+**; **₹1,500/month** via DBT. Turning 65 requires transitioning/re-verifying eligibility from SGNAY to Shravanbal.

### PSU Bank Merger Lookup Rules (Common IFSC Failure Triggers)
- Dena Bank / Vijaya Bank -> **Bank of Baroda**
- Syndicate Bank -> **Canara Bank**
- Allahabad Bank -> **Indian Bank**
- Oriental Bank of Commerce / United Bank of India -> **Punjab National Bank (PNB)**
- Andhra Bank / Corporation Bank -> **Union Bank of India**

### Failure Mode & Routing Matrix
| Code / Rule | Failure Mode | Trigger Signals (Sandbox Code or Call Symptoms) | Hedged Marathi / English Cause | Routed Destination & Required Docs |
| :--- | :--- | :--- | :--- | :--- |
| `RULE_01_NPCI` | **NPCI Aadhaar-DBT Mapper Inactive / Overwritten** | Sandbox `PFMS_NPCI_INACTIVE` OR opened a new bank account / enrolled in another DBT scheme recently. | *Likely cause:* Basic bank KYC is done, but NPCI DBT mapping is inactive or shifted to another account. | **`BANK`** — Carry Passbook, Aadhaar card, registered mobile. |
| `RULE_02_MERGER_DORMANT` | **Bank Merger IFSC / Account Dormancy** | Sandbox `PFMS_OLD_MERGED_IFSC` OR bank in merged-PSU list OR no passbook activity for 6+ months. | *Likely cause:* Payment bounced due to an old IFSC code after a bank merger or an inactive account. | **`BANK`** — Carry Passbook, Aadhaar card. |
| `RULE_03_LIFE_CERT` | **Lapsed Annual Life Certificate (*Hayat Pramanpatra*)** | Sandbox `SAS_LIFE_CERT_EXPIRED` OR regular past payments, bank OK, last biometric/face verification >12 months ago. | *Likely cause:* Pension paused because annual biometric/face life certificate renewal is overdue. | **`CSC`** — Carry Passbook, Aadhaar card, PPO ref, linked mobile. |
| `RULE_04_SANCTION_UDID` | **Sanction / Treasury / UDID Policy Hold** | Sandbox `SAS_UDID_MISSING_2026` OR disabled beneficiary without UDID card OR turned 65 OR never received first installment. | *Likely cause:* Hold at Tehsil/Treasury level or missing updated category document (e.g., UDID card per March 2026 GR). | **`CSC`** — Operator checks `sas.mahait.org` & files *Aaple Sarkar* grievance. |
| `RULE_05_OOD_ESCALATE` | **Out-of-Distribution / Low Confidence** | Dialect ambiguity, conflicting answers, or symptoms outside Rules 01–04. | *Safe handoff:* Summarizes caller's story without guessing and routes to human VLE. | **`CSC`** — Tagged `LOW_CONFIDENCE`. |

## 4. Exact 6-Line Marathi SMS "Bank & CSC Slip" Template
Dispatched within 5 seconds of call hang-up (strictly zero Aadhaar or full bank account digits):

```text
HAQ PENSION SLIP | Case: {case_id}
Yojana: {scheme_name_mr}
Shakya Karan: {hedged_cause_mr}
Kuthe Jave: {destination_mr}
Kay Nyave: {documents_mr}
Counter Sathi: "{clerk_instruction_mr}" | Callback: {day_7_date}