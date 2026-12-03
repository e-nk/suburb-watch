"""The Microburbs sandbox allowlist (key `test`, 0c per call).

Source: https://www.microburbs.com.au/api-access/sandbox
Anything outside this list returns 403 with the sandbox key.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class SandboxSuburb:
    name: str  # exact official SAL name, as the API requires
    state_abbr: str
    sample_gnaf_id: str | None
    sample_address: str | None


SANDBOX_SUBURBS: tuple[SandboxSuburb, ...] = (
    SandboxSuburb("Belmont North", "NSW", "GANSW704074813", "27 Arlington St, Belmont North"),
    SandboxSuburb("Bondi", "NSW", None, None),
    SandboxSuburb("St Kilda (Vic.)", "VIC", "GAVIC419929404", "12A Chaucer St, St Kilda"),
    SandboxSuburb(
        "Fortitude Valley", "QLD", "GAQLD162849753", "305/41 Robertson St, Fortitude Valley"
    ),
    SandboxSuburb("Subiaco", "WA", "GAWA_146662014", "36 Olive St, Subiaco"),
    SandboxSuburb("Unley", "SA", "GASA_422266490", "53 Marion St, Unley"),
    SandboxSuburb("Sandy Bay", "TAS", "GATAS702292990", "85 Lord St, Sandy Bay"),
    SandboxSuburb("Kambah", "ACT", "GAACT714845944", "9 McDowall Pl, Kambah"),
    SandboxSuburb("Nightcliff", "NT", "GANT_703835649", "16 Jacksonia Cct, Nightcliff"),
)

SANDBOX_POSTCODE = "2026"  # Bondi; postcode routes are also allowlisted
