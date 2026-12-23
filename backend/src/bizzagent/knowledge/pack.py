"""Loads and checks country-pack entries. Pure except for reading the pack files."""

import re
from datetime import date
from functools import lru_cache
from pathlib import Path

import yaml
from pydantic import BaseModel, ConfigDict, Field, HttpUrl

PACK_DIR = Path(__file__).resolve().parents[3] / "knowledge"

_NUMBER_WORDS = (
    "one two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty "
    "fifty sixty seventy eighty ninety hundred thousand million"
).split()
_NUMBER = re.compile(r"\d[\d,.]*|\b(?:" + "|".join(_NUMBER_WORDS) + r")\b", re.IGNORECASE)


class Source(BaseModel):
    model_config = ConfigDict(extra="forbid")
    url: HttpUrl
    title: str = Field(min_length=1)
    retrieved_at: date
    excerpt: str = Field(min_length=1)


class Entry(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    country: str
    topic: str
    title: dict[str, str]
    body: dict[str, str]
    sources: list[Source] = Field(min_length=1)
    verified: bool
    verified_by: str | None
    valid_from: date | None = None
    review_due: date
    #: Numbers a rule reads. They must be the numbers the excerpt states.
    params: dict[str, float] = Field(default_factory=dict)

    def stale(self, today: date) -> bool:
        return today > self.review_due


def numbers_in(text: str) -> set[str]:
    return {n.lower().rstrip(".,").replace(",", "") for n in _NUMBER.findall(text)}


def problems(entry: Entry) -> list[str]:
    """Sourcing mistakes the schema alone cannot catch (COUNTRY_PACKS §4)."""
    found = []
    if entry.verified and not entry.verified_by:
        found.append("verified without a reviewer")
    if "en" not in entry.title or "en" not in entry.body:
        found.append("no English text")
    quoted = set().union(*(numbers_in(s.excerpt) for s in entry.sources))
    for language, body in entry.body.items():
        missing = numbers_in(body) - quoted
        if missing:
            found.append(f"{language}: numbers not in any excerpt: {sorted(missing)}")
    return found


@lru_cache(maxsize=4)
def load_pack(country: str = "et") -> dict[str, Entry]:
    entries: dict[str, Entry] = {}
    for path in sorted((PACK_DIR / country).rglob("*.yaml")):
        entry = Entry.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))
        if entry.id in entries:
            raise ValueError(f"duplicate entry id {entry.id}")
        entries[entry.id] = entry
    return entries


def get_entry(entry_id: str) -> Entry | None:
    return load_pack(entry_id.split(".", 1)[0]).get(entry_id)
