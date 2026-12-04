"""Number formats for the digest email. Same rules as the website's format.ts."""

from django import template

register = template.Library()
MINUS = "−"


@register.filter
def money(v):
    if v is None:
        return "—"
    v = float(v)
    if abs(v) >= 1_000_000:
        return f"${v / 1_000_000:.2f}m"
    if abs(v) >= 10_000:
        return f"${round(v / 1_000)}k"
    return f"${v:,.0f}"


@register.filter
def pct(v, digits=2):
    if v is None:
        return "—"
    return f"{float(v):.{int(digits)}f}%".replace("-", MINUS)


@register.filter
def signed(v, digits=1):
    if v is None:
        return "—"
    v = float(v)
    s = f"{v:.{int(digits)}f}"
    return f"+{s}%" if v > 0 else f"{s}%".replace("-", MINUS)


@register.filter
def tone(v):
    """Colour for a change: blue up, red down, ink flat or missing. Matches the site."""
    if v is None or float(v) == 0:
        return "#0c0c0e"
    return "#4e4cff" if float(v) > 0 else "#b8352b"
