"""English (EN) dictionary for the generated site.

Keys are the Azerbaijani source strings used by build.py / site_features.py / content.json.
A key may also be an (az, ru) tuple when the same Azerbaijani text needs different English
depending on context.  Strings that are not found are collected in MISSING (the build prints
them and tests/scripts/test.py fail on them).  Admin-written ``en`` values in content.json
always win over this dictionary.
"""
import json
from pathlib import Path

MISSING = set()
EN = {}
_FILE = Path(__file__).resolve().parents[1] / 'data' / 'i18n_en.json'
if _FILE.is_file():
    for _k, _v in json.loads(_FILE.read_text(encoding='utf-8')).items():
        if '\x1f' in _k:
            _a, _r = _k.split('\x1f', 1)
            EN[(_a, _r)] = _v
        else:
            EN[_k] = _v


def en_text(az, ru=None):
    """English text for an Azerbaijani source string (empty stays empty)."""
    if not az:
        return ''
    if ru is not None and (az, ru) in EN:
        return EN[(az, ru)]
    if az in EN:
        return EN[az]
    if ru is not None and az == ru:
        return az  # brand / proper name written the same in AZ and RU
    MISSING.add(az)
    return az
