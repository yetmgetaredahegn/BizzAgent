"""An honest look at a model before a workspace relies on it (FR-AI-004).

It asks simple sums in three languages. A pass means "understands simple
questions", not "writes well"; the screen says so.
"""

from bizzagent.llm import prompts
from bizzagent.llm.client import ModelConfig, Output, complete

QUESTIONS: list[tuple[str, str, int]] = [
    ("en", "What is five plus three?", 8),
    ("en", "How many days are there in a week?", 7),
    ("en", "Take four away from ten. How many are left?", 6),
    ("am", "አምስት ሲደመር ሦስት ስንት ነው?", 8),
    ("am", "በአንድ ሳምንት ውስጥ ስንት ቀናት አሉ?", 7),
    ("am", "ከአስር ላይ አራት ሲቀነስ ስንት ይቀራል?", 6),
    ("om", "Shan irratti sadii yoo ida'ame meeqa ta'a?", 8),
    ("om", "Torban tokko keessa guyyaa meeqatu jira?", 7),
    ("om", "Kudhan keessaa afur yoo hir'ifame meeqatu hafa?", 6),
]


class Answers(Output):
    answers: list[int]


def check(config: ModelConfig) -> dict[str, str]:
    """Raises when the model cannot be reached or cannot give structured answers."""
    asked = "\n".join(f"{i}. {q}" for i, (_, q, _) in enumerate(QUESTIONS, 1))
    given = complete(config, prompts.load("model_check"), asked, Answers).answers
    right = [
        (lang, i < len(given) and given[i] == answer)
        for i, (lang, _, answer) in enumerate(QUESTIONS)
    ]
    return {
        lang: "pass" if all(ok for found, ok in right if found == lang) else "fail"
        for lang in ("en", "am", "om")
    }
