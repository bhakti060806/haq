"""Conversational flow: multi-slot skipping and the Sevika ack hook (pure, offline)."""
from haq.triage.prompts import PROMPTS
from tests.conftest import make_dialogue

MR = PROMPTS["mr"]


def test_ppo_turn_details_skip_redundant_questions(db):
    d = make_dialogue(db, None)
    d.start()
    d.hear("हो")
    out = d.hear("नंबर नाही, माझी श्रावणबाळ पेन्शन चार महिने आली नाही")
    assert out[-1] == MR["q_bank"]  # problem + stalled already answered


def test_multi_answer_in_triage_skips_ahead(db):
    d = make_dialogue(db, None)
    d.start()
    d.hear("हो")
    d.hear("नाही")
    out = d.hear("श्रावणबाळ पेन्शन तीन महिने आली नाही, खाते स्टेट बँकेत")
    assert out[-1].endswith(MR["q_changes"])


def test_ack_hook_prefixes_question_only_in_full_privacy(db):
    seen = []

    def ack(lang, heard):
        seen.append(heard)
        return "ताई ऐकते आहे."

    d = make_dialogue(db, None)
    d.ack = ack
    d.start()
    d.hear("हो")
    d.hear("नाही")
    out = d.hear("माझी पेन्शन आली नाही, माझा नंबर 9876543210")
    assert out[-1] == f"ताई ऐकते आहे. {MR['q_stalled']}"
    assert "9876543210" not in seen[0]  # hook only sees redacted text

    shared = make_dialogue(db, None)
    shared.ack = ack
    shared.start()
    shared.hear("नाही, स्पीकर चालू आहे")
    shared.hear("नाही")
    out = shared.hear("माझी पेन्शन आली नाही")
    assert out[-1] == f"{MR['ack']} {MR['q_stalled']}" and len(seen) == 1  # template, LLM not called
