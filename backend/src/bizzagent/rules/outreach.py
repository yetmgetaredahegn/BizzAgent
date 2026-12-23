"""When to follow up with a possible customer. A product convention, not a researched fact."""

from datetime import date, timedelta
from typing import Literal

LeadStatus = Literal["new", "contacted", "replied", "customer", "no"]
#: Days to wait after the first message and after the first reminder. Then leave them alone.
WAITS = (4, 7)


def follow_up_on(status: LeadStatus, sent_count: int, last_sent_on: date | None) -> date | None:
    """The day a reminder is due, or None when there is nothing to send."""
    if status != "contacted" or last_sent_on is None or not 1 <= sent_count <= len(WAITS):
        return None
    return last_sent_on + timedelta(days=WAITS[sent_count - 1])
