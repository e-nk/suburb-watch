"""Numeric fact-checking for LLM-written commentary.

Every number in the generated text must match a number we supplied, at the precision it
is written. "$1.2m" matches 1,240,000 (rounded to 0.1m). "4.35%" must match 4.35.
Years (1900-2100) are ignored. Anything unmatched fails the check, and the draft never
reaches a subscriber.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass, field

_MULTIPLIERS = {"k": 1e3, "m": 1e6, "mn": 1e6, "million": 1e6, "b": 1e9, "bn": 1e9, "billion": 1e9}

_NUMBER = re.compile(
    r"""
    (?P<sign>[-+−])?
    \$?
    (?<![\w.])
    (?P<num>\d{1,3}(?:,\d{3})+|\d+)(?:\.(?P<dec>\d+))?
    (?:%|\s?(?P<suffix>million|billion|mn|bn|bp|k|m|b)\b)?
    """,
    re.VERBOSE | re.IGNORECASE,
)


@dataclass(frozen=True)
class ExtractedNumber:
    text: str
    value: float
    tolerance: float  # half a unit of the displayed precision


@dataclass
class FactCheckResult:
    passed: bool
    checked: list[ExtractedNumber] = field(default_factory=list)
    unmatched: list[ExtractedNumber] = field(default_factory=list)

    def as_dict(self) -> dict:
        return {
            "passed": self.passed,
            "checked": [n.text for n in self.checked],
            "unmatched": [n.text for n in self.unmatched],
        }


def extract_numbers(text: str) -> list[ExtractedNumber]:
    found: list[ExtractedNumber] = []
    for m in _NUMBER.finditer(text):
        raw_int = m.group("num").replace(",", "")
        dec = m.group("dec") or ""
        suffix = (m.group("suffix") or "").lower()
        value = float(f"{raw_int}.{dec}" if dec else raw_int)
        unit = 10 ** (-len(dec))
        if suffix in _MULTIPLIERS:
            mult = _MULTIPLIERS[suffix]
            value *= mult
            unit *= mult
        elif suffix == "bp":
            value /= 100  # basis points -> percentage points
            unit /= 100
        if m.group("sign") in ("-", "−"):
            value = -value
        if not dec and not suffix and 1900 <= value <= 2100:
            continue  # a year, not a claim
        found.append(ExtractedNumber(m.group(0).strip(), value, unit / 2))
    return found


def _matches(n: ExtractedNumber, fact: float) -> bool:
    eps = 1e-9 + abs(fact) * 1e-12
    return abs(n.value - fact) <= n.tolerance + eps or abs(abs(n.value) - abs(fact)) <= (
        n.tolerance + eps
    )


def check(text: str, facts: Mapping[str, float]) -> FactCheckResult:
    numbers = extract_numbers(text)
    values = [v for v in facts.values() if v is not None]
    unmatched = [n for n in numbers if not any(_matches(n, f) for f in values)]
    return FactCheckResult(passed=not unmatched, checked=numbers, unmatched=unmatched)
