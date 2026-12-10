"""Neural slot extractor on Sarvam chat (JSON mode). Same slots and rules as the Claude one:
the model never diagnoses; the payload is schema-validated or the facade falls back to lexicon."""
from __future__ import annotations

import json

from haq.config import get_settings
from haq.engine.types import SymptomProfile
from haq.nlu.llm_claude import SYSTEM, LlmSlots, to_profile
from haq.voice.providers import sarvam_post

JSON_RULE = "\nReply with ONE JSON object only, matching this JSON schema:\n" + json.dumps(LlmSlots.model_json_schema())


def extract(turns: list[tuple[str, str]]) -> SymptomProfile:
    s = get_settings()
    if not s.sarvam_api_key:
        raise RuntimeError("SARVAM_API_KEY unset")
    j = sarvam_post("/v1/chat/completions", s.sarvam_api_key, json={
        "model": s.sarvam_llm_model,
        "messages": [{"role": "system", "content": SYSTEM + JSON_RULE},
                     {"role": "user", "content": "\n".join(f"[Q:{q}] {t}" for q, t in turns)}],
        "response_format": {"type": "json_object"},
        "max_tokens": 512,
        "temperature": 0,
    })
    content = j["choices"][0]["message"]["content"]
    # tolerate code fences / preamble around the object; schema validation still applies
    return to_profile(LlmSlots.model_validate_json(content[content.index("{"): content.rindex("}") + 1]), "SARVAM")
