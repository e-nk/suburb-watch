"""Generates analysis.ipynb. Edit the notebook directly after this; the script is just the seed."""

import nbformat as nbf

md, code = nbf.v4.new_markdown_cell, nbf.v4.new_code_cell

cells = [
    md(
        "# Suburb Watch: affordability and forecast uncertainty\n\n"
        "**Question.** In the nine Microburbs sandbox suburbs, how much of a median household's "
        "income goes on repaying a typical house, how sensitive is that to the cash rate, and how "
        "wide is the uncertainty in each suburb's growth forecast?\n\n"
        "**Why it matters.** A single forecast number hides risk. A buyer in a suburb with a wide "
        "band is taking a different bet from one in a suburb with a narrow band, even at the same "
        "most-likely growth.\n\n"
        "All numbers come from `suburbwatch_core`, the same package the app uses."
    ),
    code(
        "import pandas as pd\n"
        "import matplotlib.pyplot as plt\n\n"
        "from suburbwatch_core import analysis\n"
        "from suburbwatch_core.client import MicroburbsClient\n"
        "from suburbwatch_core.config import get_settings\n"
        "from suburbwatch_core.sandbox import SANDBOX_SUBURBS\n"
        "from suburbwatch_core.snapshot import collect, fetch_cash_rate\n\n"
        "settings = get_settings()\n"
        "print('sandbox' if settings.is_sandbox else 'LIVE KEY: calls are billed')"
    ),
    md("## 1. Data\nOne snapshot per sandbox suburb, plus the current cash rate."),
    code(
        "client = MicroburbsClient(settings=settings)\n"
        "cash_rate = fetch_cash_rate(client)\n"
        "snaps = [collect(client, s.name, cash_rate_pct=cash_rate,\n"
        "                 lender_margin_pp=settings.lender_margin_pp) for s in SANDBOX_SUBURBS]\n\n"
        "rows = []\n"
        "for s in snaps:\n"
        "    h = s.forecast.house\n"
        "    rows.append({\n"
        "        'suburb': s.suburb,\n"
        "        'growth_low': h.low if h else None,\n"
        "        'growth_mid': h.mid if h else None,\n"
        "        'growth_high': h.high if h else None,\n"
        "        'band_width': h.width if h else None,\n"
        "        'median_price': s.median_price_house,\n"
        "        'income_weekly': s.household_income_weekly,\n"
        "        'affordability': s.affordability_ratio,\n"
        "        'errors': ', '.join(s.errors) or '',\n"
        "    })\n"
        "df = pd.DataFrame(rows).set_index('suburb')\n"
        "print(f'cash rate: {cash_rate}%  |  API cost this run: {client.total_cost_cents}c')\n"
        "df"
    ),
    md(
        "## 2. Forecast uncertainty\n"
        "Each bar spans low to high. The dot is the most-likely value. Sorted by band width."
    ),
    code(
        "d = df.dropna(subset=['growth_mid']).sort_values('band_width')\n"
        "fig, ax = plt.subplots(figsize=(8, 0.5 * len(d) + 1))\n"
        "ax.hlines(d.index, d.growth_low, d.growth_high, lw=6, alpha=0.3)\n"
        "ax.plot(d.growth_mid, d.index, 'o')\n"
        "ax.axvline(0, lw=0.8, color='grey')\n"
        "ax.set_xlabel('Annualised house price growth forecast (%)')\n"
        "ax.set_title('Most-likely growth and its range')\n"
        "plt.tight_layout()"
    ),
    md(
        "## 3. Affordability and rate sensitivity\n"
        "Affordability = monthly P&I repayment on the median house (20% deposit, 30 years, "
        "cash rate + lender margin) / median monthly household income. 30% is the usual "
        "mortgage-stress line."
    ),
    code(
        "sens = []\n"
        "for s in snaps:\n"
        "    if s.median_price_house and s.household_income_weekly and cash_rate is not None:\n"
        "        inp = analysis.AffordabilityInputs(\n"
        "            price=s.median_price_house,\n"
        "            household_income_weekly=s.household_income_weekly,\n"
        "            cash_rate_pct=cash_rate,\n"
        "            lender_margin_pp=settings.lender_margin_pp,\n"
        "        )\n"
        "        sens.append(analysis.rate_sensitivity(inp).assign(suburb=s.suburb))\n"
        "sens_df = pd.concat(sens) if sens else pd.DataFrame()\n"
        "sens_df.pivot(index='suburb', columns='delta_bp', values='affordability_ratio') "
        "if not sens_df.empty else 'Not enough data: check probe output for price/income.'"
    ),
    md(
        "## Assumptions\n"
        "- Lender margin over cash rate: `LENDER_MARGIN_PP` (default 2.5pp). A real buyer's rate "
        "varies by lender, LVR and loan type.\n"
        "- 20% deposit, 30-year principal and interest, no LMI, no stamp duty in the ratio.\n"
        "- Median household income is the suburb's census figure, not the income of likely "
        "buyers.\n\n"
        "## Limitations\n"
        "- Nine suburbs, one per state or territory. That's a demonstration, not a sample. No "
        "cross-suburb model is fitted on purpose.\n"
        "- Forecasts are Microburbs' own. This notebook presents their uncertainty; it doesn't "
        "re-estimate it.\n"
        "- Census income is dated relative to current prices, which overstates affordability in "
        "fast-rising suburbs."
    ),
]

nb = nbf.v4.new_notebook(
    cells=cells, metadata={"kernelspec": {"name": "python3", "display_name": "Python 3"}}
)
nbf.write(nb, "notebooks/analysis.ipynb")
print("wrote notebooks/analysis.ipynb")
