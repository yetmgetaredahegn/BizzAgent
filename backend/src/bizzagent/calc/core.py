"""Calculators with step traces.

The web keeps a copy in ``web/src/lib/calc.ts``. Both are tested against
``contracts/golden/calc.json``, so they cannot drift apart unnoticed.
Labels and warnings are message ids; the client translates them.
"""

import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from typing import Literal

Unit = Literal["birr", "percent", "count", "months"]
Op = Literal["+", "−", "×", "÷", "="]


@dataclass(frozen=True)
class CalcStep:
    label: str
    value: float
    unit: Unit
    op: Op | None = None
    input: str | None = None


@dataclass(frozen=True)
class CalcResult:
    value: float
    unit: Unit
    steps: list[CalcStep]
    warnings: list[str] = field(default_factory=list)


def _round(n: float, places: int = 2) -> float:
    """Round half up, like the web copy. Python's own round() rounds half to even."""
    scale = 10**places
    return float(math.floor(n * scale + 0.5) / scale)


def _finite(*values: float) -> None:
    if not all(math.isfinite(v) for v in values):
        raise ValueError("inputs must be finite numbers")


def gross_margin(price: float, cost: float) -> CalcResult:
    _finite(price, cost)
    if price <= 0:
        raise ValueError("price must be above zero")
    if cost < 0:
        raise ValueError("cost must not be negative")
    profit = price - cost
    margin = _round(profit / price * 100, 1)
    return CalcResult(
        value=margin,
        unit="percent",
        warnings=["calc.warn.costAbovePrice"] if cost > price else [],
        steps=[
            CalcStep("calc.price", price, "birr", input="price"),
            CalcStep("calc.cost", cost, "birr", op="−", input="cost"),
            CalcStep("calc.profit", profit, "birr", op="="),
            CalcStep("calc.divPrice", price, "birr", op="÷"),
            CalcStep("calc.margin", margin, "percent", op="="),
        ],
    )


def break_even(fixed_costs: float, price: float, variable_cost: float) -> CalcResult:
    _finite(fixed_costs, price, variable_cost)
    if fixed_costs < 0 or variable_cost < 0:
        raise ValueError("costs must not be negative")
    contribution = price - variable_cost
    if contribution <= 0:
        raise ValueError("price must be above the variable cost")
    units = math.ceil(fixed_costs / contribution)
    return CalcResult(
        value=units,
        unit="count",
        steps=[
            CalcStep("calc.fixed", fixed_costs, "birr", input="fixed"),
            CalcStep("calc.contribution", contribution, "birr", op="÷"),
            CalcStep("calc.breakEven", units, "count", op="="),
        ],
    )


def runway(savings: float, monthly_spend: float) -> CalcResult:
    """Whole months that savings last. A part month is not one you can count on."""
    _finite(savings, monthly_spend)
    if monthly_spend <= 0:
        raise ValueError("monthly spend must be above zero")
    if savings < 0:
        raise ValueError("savings must not be negative")
    months = math.floor(savings / monthly_spend)
    return CalcResult(
        value=months,
        unit="months",
        warnings=["calc.warn.runwayShort"] if months < 3 else [],
        steps=[
            CalcStep("calc.savings", savings, "birr", input="savings"),
            CalcStep("calc.monthlySpend", monthly_spend, "birr", op="÷", input="monthlySpend"),
            CalcStep("calc.runway", months, "months", op="="),
        ],
    )


def equity_split(shares: Sequence[float]) -> CalcResult:
    """Check that founders' shares add up to 100 %. It never recommends a split."""
    _finite(*shares)
    if not shares:
        raise ValueError("at least one founder is needed")
    if any(s < 0 or s > 100 for s in shares):
        raise ValueError("a share must be between 0 and 100")
    total = _round(sum(shares))
    steps = [
        CalcStep("calc.founderShare", s, "percent", op=None if i == 0 else "+", input=f"share{i}")
        for i, s in enumerate(shares)
    ]
    return CalcResult(
        value=total,
        unit="percent",
        warnings=[] if total == 100 else ["calc.warn.sharesNot100"],
        steps=[*steps, CalcStep("calc.sharesTotal", total, "percent", op="=")],
    )


def vested_percent(total_months: int, cliff_months: int, elapsed_months: int) -> CalcResult:
    """Nothing before the cliff, then a steady monthly share until the end."""
    if total_months <= 0:
        raise ValueError("vesting period must be above zero")
    if not 0 <= cliff_months <= total_months:
        raise ValueError("the cliff must be within the vesting period")
    if elapsed_months < 0:
        raise ValueError("elapsed months must not be negative")
    counted = min(elapsed_months, total_months)
    before = counted < cliff_months
    pct = 0.0 if before else _round(counted / total_months * 100, 1)
    return CalcResult(
        value=pct,
        unit="percent",
        warnings=["calc.warn.beforeCliff"] if before else [],
        steps=[
            CalcStep("calc.elapsed", counted, "months", input="elapsed"),
            CalcStep("calc.vestPeriod", total_months, "months", op="÷", input="total"),
            CalcStep("calc.vested", pct, "percent", op="="),
        ],
    )
