"""The idea guide, the interview reader and the outreach writer."""

from collections.abc import Callable
from dataclasses import dataclass

from bizzagent.agents import LANGUAGES
from bizzagent.errors import DomainError
from bizzagent.llm import prompts
from bizzagent.llm.client import ModelConfig, Output, complete
from bizzagent.llm.redaction import redact
from bizzagent.llm.verify import invented_numbers, is_quote, numbers


class Assumption(Output):
    belief: str
    sign_it_is_wrong: str


class Guide(Output):
    customer: str
    problem: str
    assumptions: list[Assumption]
    questions: list[str]

    def text(self) -> str:
        beliefs = [f"{a.belief} {a.sign_it_is_wrong}" for a in self.assumptions]
        return " ".join([self.customer, self.problem, *beliefs, *self.questions])


class Reading(Output):
    who: str
    problem: bool | None
    problem_quote: str | None
    pay_birr: float | None
    pay_quote: str | None
    summary: str


class Message(Output):
    message: str


@dataclass(frozen=True)
class CheckedReading:
    who: str
    problem: bool | None
    problem_quote: str | None
    pay_birr: float | None
    pay_quote: str | None
    summary: str


def _tag(name: str, text: str) -> str:
    """User text between tags it cannot close itself."""
    return f"<{name}>\n{redact(text).replace('<', '‹').replace('>', '›')}\n</{name}>"


def _without_invented_numbers[T: Output](
    config: ModelConfig, system: str, user: str, schema: type[T], text_of: Callable[[T], str]
) -> T:
    """Ask once more when the model wrote a number nobody gave it; then give up."""
    result = complete(config, system, user, schema)
    found = invented_numbers(text_of(result), user)
    if not found:
        return result
    again = f"{user}\n\nYour last answer used numbers that are not in the data. Write without them."
    result = complete(config, system, again, schema)
    if invented_numbers(text_of(result), user):
        raise DomainError("ai_unsupported", 502)
    return result


def write_guide(config: ModelConfig, idea: str, segment: str, language: str) -> Guide:
    system = prompts.load("idea_guide").replace("{language}", LANGUAGES[language])
    user = "\n".join([_tag("idea", idea), _tag("group", segment)])
    guide = _without_invented_numbers(config, system, user, Guide, Guide.text)
    if not guide.assumptions or not guide.questions:
        raise DomainError("ai_bad_output", 502)
    return guide


def read_interview(config: ModelConfig, idea: str, notes: str, language: str) -> CheckedReading:
    """What the notes say. A claim without its exact words in the notes is dropped."""
    system = prompts.load("interview_reader").replace("{language}", LANGUAGES[language])
    user = "\n".join([_tag("idea", idea), _tag("notes", notes)])
    raw = complete(config, system, user, Reading)
    has_problem_quote = is_quote(raw.problem_quote, notes)
    pay_ok = (
        raw.pay_birr is not None
        and 0 <= raw.pay_birr <= 1e9
        and is_quote(raw.pay_quote, notes)
        and f"{raw.pay_birr:.10g}" in numbers(raw.pay_quote or "")
    )
    return CheckedReading(
        who=redact(raw.who).strip()[:80],
        problem=raw.problem if has_problem_quote else None,
        problem_quote=raw.problem_quote if has_problem_quote else None,
        pay_birr=raw.pay_birr if pay_ok else None,
        pay_quote=raw.pay_quote if pay_ok else None,
        summary="" if invented_numbers(raw.summary, notes) else raw.summary.strip()[:400],
    )


GOALS = {
    "learn": "ask for a short conversation to learn how this person deals with the problem today. "
    "Do not sell or describe a product.",
    "sell": "offer this person to be one of the first customers, and ask if they want to see it.",
    "remind": "a gentle reminder of an earlier message that got no answer. Make it easy to say no.",
}


def write_message(
    config: ModelConfig,
    *,
    goal: str,
    idea: str,
    sender: str,
    who: str,
    place: str,
    why: str,
    language: str,
) -> str:
    system = (
        prompts.load("outreach")
        .replace("{language}", LANGUAGES[language])
        .replace("{goal}", GOALS[goal])
    )
    user = "\n".join(
        [
            _tag("founder", sender),
            _tag("idea", idea),
            _tag("person", who),
            _tag("where_they_are", place),
            _tag("why_this_person", why),
        ]
    )
    result = _without_invented_numbers(config, system, user, Message, lambda m: m.message)
    text = result.message.strip()
    if not text or len(text) > 2000:
        raise DomainError("ai_bad_output", 502)
    return text
