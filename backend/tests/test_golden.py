"""The Python rules reproduce the cases shared with the web (contracts/golden)."""

import json
from dataclasses import asdict
from pathlib import Path
from typing import Any

import pytest

from bizzagent import calc
from bizzagent.rules import designation, validation

GOLDEN = Path(__file__).resolve().parents[2] / "contracts" / "golden"
CALC = json.loads((GOLDEN / "calc.json").read_text(encoding="utf-8"))
VALIDATION = json.loads((GOLDEN / "validation.json").read_text(encoding="utf-8"))
DESIGNATION = json.loads((GOLDEN / "designation.json").read_text(encoding="utf-8"))
FUNCTIONS: dict[str, Any] = {
    "grossMargin": calc.gross_margin,
    "breakEven": calc.break_even,
    "runway": calc.runway,
    "equitySplit": calc.equity_split,
    "vestedPercent": calc.vested_percent,
}


def _criteria(rows: list[dict[str, Any]]) -> list[validation.Criterion]:
    return [
        validation.Criterion(c["id"], c["signal"], c["minCount"], c["of"], c.get("minBirr"))
        for c in rows
    ]


@pytest.mark.parametrize("case", CALC["cases"], ids=lambda c: f"{c['fn']}{c['args']}")
def test_calc(case: dict[str, Any]) -> None:
    result = asdict(FUNCTIONS[case["fn"]](*case["args"]))
    result["steps"] = [{k: v for k, v in s.items() if v is not None} for s in result["steps"]]
    assert result == case["expected"]


@pytest.mark.parametrize("case", CALC["errors"], ids=lambda c: f"{c['fn']}{c['args']}")
def test_calc_refuses(case: dict[str, Any]) -> None:
    with pytest.raises(ValueError):
        FUNCTIONS[case["fn"]](*case["args"])


@pytest.mark.parametrize("case", VALIDATION["verdicts"], ids=lambda c: c["name"])
def test_verdict(case: dict[str, Any]) -> None:
    evidence = [validation.Evidence(e["problem"], e["payBirr"]) for e in case["evidence"]]
    result = validation.verdict(
        _criteria(case["criteria"]), evidence, case["round"], case["maxRounds"]
    )
    assert asdict(result) == case["expected"]


@pytest.mark.parametrize("case", VALIDATION["criteria"])
def test_criteria(case: dict[str, Any]) -> None:
    check = validation.validate_criteria(_criteria(case["criteria"]), case["maxRounds"])
    assert check == case["expected"]


@pytest.mark.parametrize("case", DESIGNATION, ids=lambda c: c["name"])
def test_designation(case: dict[str, Any]) -> None:
    packed = [
        designation.PackedCriterion(c["id"], e["id"], e["verified"], e["passes"])
        if (e := c["entry"])
        else designation.PackedCriterion(c["id"])
        for c in case["criteria"]
    ]
    check = designation.check_designation(packed)
    assert {
        "result": check.result,
        "unsourced": check.unsourced,
        "statuses": [c.status for c in check.criteria],
    } == case["expected"]
