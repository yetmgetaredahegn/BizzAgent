"""Contact details a model does not need are taken out before a prompt is sent."""

import re

_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
#: A plus or a leading 0, then eight or more digits. Birr amounts do not start with either.
_PHONE = re.compile(r"(?<![\w.,])(?:\+|0)\d(?:[ ()-]?\d){7,13}(?!\w)")


def redact(text: str) -> str:
    return _PHONE.sub("[phone]", _EMAIL.sub("[email]", text))
