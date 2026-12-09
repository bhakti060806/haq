# Haq — last-mile pension unblocker

The flow: missed call → Marathi/Hindi voice triage → 6-line Marathi SMS slip → CSC operator dashboard → Day-7 callback.

All registry data is simulated: **SJSA / PFMS Sandbox Adapter**.

```bash
uv sync
uv run pytest                                   # full suite (offline)
uv run pytest tests/test_golden_dialects.py     # 20 golden dialect cases
uv run pytest -m llm                            # live Claude extractor (ant auth login, or set ANTHROPIC_API_KEY)
uv run uvicorn haq.api.main:app --reload        # API on :8000
```

Try a call without a phone:

```bash
curl -X POST localhost:8000/api/demo/simulate -H 'content-type: application/json' \
  -d '{"phone":"9000030002","utterances":["हो"]}'
```

Env (`HAQ_` prefix): `DATABASE_URL`, `PHONE_HASH_SECRET`, `VAULT_KEY`, `EXTRACTOR` (`lexicon`|`llm`), `SMS_PROVIDER`.

Docs: `docs/PRD.md`, `ARCHITECTURE.md`, `DECISIONS.md`. Round 1 prototype: `archive/round1/`.

## Stage demo

```bash
uv run python -m haq.db.seed --demo             # 34 sandbox registry rows + 21 background cases (Baramati cluster)
uv run uvicorn haq.api.main:app --port 8000
cd dashboard && npm install && npm run build && npm run start   # http://localhost:3000, stage call at /call
```

Persona phones default to `9000000001..4`. To point them at team handsets, set `HAQ_DEMO_PHONES=a,b,c,d` in `.env` (never commit real numbers).
