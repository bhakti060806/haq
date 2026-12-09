from haq.cases import log_ground_truth, record_call, run_day7, set_status
from haq.db.models import AuditLog, ContactVault, SmsMessage, TranscriptTurn
from tests.conftest import run_call


def _bank_ticket(db):
    d = run_call(db, "9123400099", ["हो", "408203"])
    return record_call(db, d.result, channel="TEXT_SIM", phone="9123400099")


def test_case_ids_sequential(db):
    a, b = _bank_ticket(db), _bank_ticket(db)
    assert (a.case_id, b.case_id) == ("HQ-1001", "HQ-1002")
    assert a.day7_due_date.isoformat() == "2026-12-17"


def test_day7_no_escalates_bank_to_csc_priority(db):
    t = _bank_ticket(db)
    assert t.destination == "BANK"
    cb = run_day7(db, t, answer="no", trigger="DEMO_BUTTON")
    assert cb.outcome == "NOT_ARRIVED"
    assert (t.status, t.destination) == ("CSC_PRIORITY_ESCALATED", "CSC")
    assert db.query(SmsMessage).filter_by(case_id=t.case_id, kind="DAY7_FOLLOWUP").count() == 1


def test_day7_yes_verifies(db):
    t = _bank_ticket(db)
    run_day7(db, t, answer="yes", trigger="DEMO_BUTTON")
    assert t.status == "VERIFIED_RESOLVED"


def test_receipt_sends_confirmation(db):
    t = _bank_ticket(db)
    set_status(db, t, status=None, receipt_no="AS/2026/77812", actor="OPERATOR:demo")
    assert t.status == "GRIEVANCE_FILED"
    assert db.query(SmsMessage).filter_by(case_id=t.case_id, kind="RECEIPT_CONFIRM").count() == 1


def test_ground_truth_agreement(db):
    t = _bank_ticket(db)
    g = log_ground_truth(db, t, verified="MERGER_IFSC_OR_DORMANT", notes="IFSC updated, call 9876543210", operator_ref="demo")
    assert g.agrees and "9876543210" not in g.notes_redacted
    assert db.query(AuditLog).filter_by(case_id=t.case_id, action="ground_truth.logged").count() == 1


def test_spoken_aadhaar_never_stored_and_phone_vaulted(db):
    d = run_call(db, "9123400098", ["हो, माझा आधार 1234 5678 9012", "नाही", "पेन्शन तीन महिने आली नाही"])
    record_call(db, d.result, channel="TEXT_SIM", phone="9123400098")
    texts = " ".join(t.text_redacted for t in db.query(TranscriptTurn))
    assert "9012" not in texts
    v = db.query(ContactVault).one()
    assert "9123400098" not in v.phone_e164_encrypted


def test_personas_route_as_scripted(db):
    """FINALE_DEMO §1: the 4 stage personas, looked up by their caller phone."""
    expected = {"9000000001": ("RULE_01_NPCI", "BANK"), "9000000002": ("RULE_02_MERGER_DORMANT", "BANK"),
                "9000000003": ("RULE_03_LIFE_CERT", "CSC"), "9000000004": ("RULE_04_SANCTION_UDID", "CSC")}
    for phone, (rule, dest) in expected.items():
        dx = run_call(db, phone, ["हो"]).result.diagnosis
        assert (dx.rule_id.value, dx.destination.value) == (rule, dest)


def test_demo_seed_builds_cluster(db):
    from haq.db.models import Ticket
    from haq.db.seed import seed_demo_tickets

    assert seed_demo_tickets(db) == 21
    assert db.query(Ticket).filter_by(taluka="Baramati").count() == 15
    assert seed_demo_tickets(db) == 0  # idempotent
