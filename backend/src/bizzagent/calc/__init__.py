"""Pure calculators. Every figure shown to a user comes from here, with its steps."""

from bizzagent.calc.core import (
    CalcResult,
    CalcStep,
    break_even,
    equity_split,
    gross_margin,
    runway,
    vested_percent,
)

__all__ = [
    "CalcResult",
    "CalcStep",
    "break_even",
    "equity_split",
    "gross_margin",
    "runway",
    "vested_percent",
]
