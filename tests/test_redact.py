from haq.privacy.masking import hash_phone, mask_phone
from haq.privacy.redact import REDACTED_NUMBER, REDACTED_SECRET, redact


def test_aadhaar_latin_spaced():
    assert redact("माझा आधार 1234 5678 9012 आहे") == f"माझा आधार {REDACTED_NUMBER} आहे"


def test_aadhaar_devanagari():
    assert "१२३४" not in redact("आधार १२३४५६७८९०१२")


def test_phone_ten_digits_and_account_number():
    assert redact("call 98765-43210") == f"call {REDACTED_NUMBER}"
    assert redact("account 001234567890123") == f"account {REDACTED_NUMBER}"


def test_keeps_six_digit_ppo_and_dates():
    assert redact("PPO 408219, दिनांक 17-12-2026") == "PPO 408219, दिनांक 17-12-2026"


def test_otp_and_pin_codes():
    assert REDACTED_SECRET in redact("OTP 4821 आला")
    assert "4821" not in redact("मेरा पिन 4821 है")


def test_phone_masking_and_hash_stable():
    assert mask_phone("+91 90000 30001") == "XXXXXX0001"
    assert hash_phone("+919000030001") == hash_phone("09000030001")
