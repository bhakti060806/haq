# Haq Finale Architecture

Neural parts only *understand* (Indic STT/TTS, the Claude slot extractor, the OOD signals). Symbolic parts *decide*: the rule engine, routing, confidence and SMS.

```
caller ─► telephony webhook / Browser Mic WS ─► Dialogue FSM (haq/triage/dialogue.py)
              PRIVACY_GATE → [IDENTIFY_PPO] → registry result | TRIAGE Q1..Q5 → DONE
                     │                                 │
       Sandbox Registry Adapter            extractor (Claude | lexicon) → SymptomProfile
       (haq/registry)                                  │
                     └──────────► rules.diagnose() ◄───┘  (haq/engine/rules.py)
                                        │
             cases.record_call() → SQLite tickets + 6-line SMS slip + Day-7 callback
                                        │
                     events.publish() → GET /api/stream (SSE) → CSC dashboard
```

| Module | Responsibility |
|---|---|
| `haq/privacy` | Redacts 10+ digit runs and OTP/PIN codes (Latin + Devanagari). Masks and HMAC-hashes phones. Fernet contact vault. |
| `haq/policy` | Versioned JSON: GR rule texts (mr/hi/en), PSU merger map, bank aliases |
| `haq/nlu` | Lexicon extractor (default), Claude structured-output extractor, OOD score |
| `haq/engine` | Deterministic RULE_01..05, registry code map, confidence and single destination |
| `haq/triage` | Pure dialogue FSM and spoken prompts |
| `haq/cases.py` | Persists tickets, sends SMS, runs Day-7, handles status/receipt and ground truth. Writes the audit log. |
| `haq/api/main.py` | Dashboard REST, SSE, `/api/demo/simulate`, `WS /demo/browser-call` |

The DB schema is in `haq/db/models.py`. `tests/test_schema_privacy.py` enforces that it has no column for Aadhaar, full account numbers, OTPs, PINs or audio.
