"""
GSTIN structural validation and state-code extraction.

Format: 2 digits state code + 10 char PAN + 1 entity code + 1 'Z' (fixed)
+ 1 checksum char = 15 characters total.

This validates *structure* only (regex + state-code lookup), which is
what's feasible offline. It does NOT confirm the GSTIN is active/registered
with GSTN -- that requires a live GSTN API call (see services/gstn_client.py
stub), which should run before an invoice is finalized against a new party.
"""
import re

GSTIN_REGEX = re.compile(r"^(\d{2})([A-Z]{5}\d{4}[A-Z])([1-9A-Z])(Z)([0-9A-Z])$")

STATE_CODE_MAP = {
    "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab",
    "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi",
    "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim",
    "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram",
    "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
    "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
    "24": "Gujarat", "25": "Daman and Diu (legacy)", "26": "Dadra and Nagar Haveli and Daman and Diu",
    "27": "Maharashtra", "28": "Andhra Pradesh (old)", "29": "Karnataka",
    "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu",
    "34": "Puducherry", "35": "Andaman and Nicobar Islands", "36": "Telangana",
    "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory",
}


class GSTINValidationError(ValueError):
    pass


def validate_gstin_structure(gstin: str) -> bool:
    if not gstin or len(gstin) != 15:
        return False
    return bool(GSTIN_REGEX.match(gstin.upper()))


def extract_state_code(gstin: str) -> str:
    if not validate_gstin_structure(gstin):
        raise GSTINValidationError(f"Invalid GSTIN structure: {gstin}")
    return gstin[:2]


def extract_pan(gstin: str) -> str:
    if not validate_gstin_structure(gstin):
        raise GSTINValidationError(f"Invalid GSTIN structure: {gstin}")
    return gstin[2:12]


def state_name_for_code(state_code: str) -> str:
    return STATE_CODE_MAP.get(state_code, "Unknown")


def require_valid_gstin(gstin: str, field_name: str = "gstin") -> str:
    """Raises GSTINValidationError with a field-attributable message; call this
    at every entry point that accepts a GSTIN (company create, invoice party)."""
    if not validate_gstin_structure(gstin):
        raise GSTINValidationError(f"{field_name}: '{gstin}' is not a structurally valid GSTIN")
    return gstin.upper()
