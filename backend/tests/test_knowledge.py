import ast
import re
from datetime import date
from pathlib import Path

import pytest

import bizzagent
from bizzagent.knowledge import load_pack, problems
from bizzagent.knowledge.pack import Entry
from bizzagent.rules.readiness import CRITERIA, readiness

PURE = ("calc", "rules", "knowledge")
FORBIDDEN = ("langchain", "langgraph", "openai", "anthropic", "httpx", "sqlalchemy", "fastapi")


@pytest.mark.parametrize("entry", load_pack().values(), ids=lambda e: e.id)
def test_entries_are_sourced(entry: Entry) -> None:
    assert problems(entry) == []


def test_unquoted_number_is_caught() -> None:
    entry = load_pack()["et.startup.founder_share"]
    wrong = entry.model_copy(update={"body": {"en": "The founder holds at least 51 percent."}})
    assert problems(wrong)


def test_rule_numbers_match_the_quoted_text() -> None:
    pack = load_pack()
    words = {25: "Twenty Five", 5: "Five", 30: "Thirty", 2: "Two"}
    for entry in pack.values():
        for value in entry.params.values():
            text = " ".join(s.excerpt for s in entry.sources)
            digits = re.search(rf"\b{int(value)} ?%", text)
            assert words.get(int(value), "-").lower() in text.lower() or digits, entry.id


def test_stage_points_add_up_to_a_hundred() -> None:
    params = load_pack()["et.startup.early_stage"].params
    assert set(params) == {*CRITERIA, "pass_mark"}
    assert sum(params[c] for c in CRITERIA) == 100


def test_readiness_is_the_most_the_evidence_could_earn() -> None:
    points = load_pack()["et.startup.early_stage"].params
    nothing = readiness({"problem": "  "}, points)
    assert (nothing.at_most, nothing.enough, nothing.missing[0]) == (0, False, "problem")
    most = {c: "x" for c in CRITERIA if c != "problem"}
    assert (readiness(most, points).at_most, readiness(most, points).enough) == (70, True)
    assert not readiness({**most, "pivot": ""}, points).enough


def test_nothing_is_verified_without_a_named_reviewer() -> None:
    assert all(e.verified_by for e in load_pack().values() if e.verified)


def test_stale_after_review_date() -> None:
    entry = load_pack()["et.startup.age"]
    assert not entry.stale(entry.review_due)
    assert entry.stale(date(2100, 1, 1))


@pytest.mark.parametrize("package", PURE)
def test_pure_packages_import_no_model_or_io_libraries(package: str) -> None:
    root = Path(bizzagent.__file__).parent / package
    for path in root.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            names = (
                [a.name for a in node.names]
                if isinstance(node, ast.Import)
                else [node.module or ""]
                if isinstance(node, ast.ImportFrom)
                else []
            )
            assert not [n for n in names if n.startswith(FORBIDDEN)], path
