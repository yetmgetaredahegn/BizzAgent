"""For whoever runs the service: print a one-time password link for someone.

    python -m bizzagent.services.reset_link person@example.com

First make sure that you are talking to the account's owner (docs/ops/RUNBOOK.md).
"""

import sys

from bizzagent.services.accounts import RESET_MINUTES, reset_link

if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python -m bizzagent.services.reset_link EMAIL")
    found = reset_link(sys.argv[1])
    if found is None:
        raise SystemExit("No account has this address.")
    print(f"{found[0]}\nWorks once, for {RESET_MINUTES} minutes.")
