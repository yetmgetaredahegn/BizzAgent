"""Deterministic checks on model text. The model is never a source of numbers or quotes."""

import re

_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")


def _plain(number: str) -> str:
    """1,500 and 1500 are the same number; so are 2.0 and 2."""
    value = re.sub(r",(?=\d{3}(?:\D|$))", "", number)
    return value.rstrip("0").rstrip(".") if "." in value else value


def numbers(text: str) -> set[str]:
    return {_plain(n) for n in _NUMBER.findall(text)}


def invented_numbers(text: str, *sources: str) -> set[str]:
    """Numbers written in digits that appear in none of the sources."""
    return numbers(text) - set().union(*(numbers(s) for s in sources))


def _words(text: str) -> str:
    return " ".join(text.split()).casefold()


def is_quote(quote: str | None, source: str) -> bool:
    """The quote appears word for word in the source, ignoring case and spacing."""
    return bool(quote and quote.strip()) and _words(quote or "") in _words(source)
