import re

from haq.db.models import Base

BANNED = re.compile(r"aadhaar|aadhar|account_no|account_number|otp|(^|_)pin($|_)|audio_blob|raw_audio")


def test_no_sensitive_columns():
    for table in Base.metadata.tables.values():
        for col in table.columns:
            assert not BANNED.search(col.name), f"{table.name}.{col.name}"


def test_account_digits_limited_to_last4():
    col = Base.metadata.tables["registry_beneficiaries"].columns["account_last4"]
    assert col.type.length == 4
