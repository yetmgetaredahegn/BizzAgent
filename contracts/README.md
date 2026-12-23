# Shared contracts

`golden/*.json` holds cases that the Python rules (`backend/src/bizzagent/{calc,rules}`) and
their web copies (`web/src/lib`) must both reproduce exactly. `backend/tests/test_golden.py` and
`web/src/lib/golden.test.ts` read the same files, so a change to one side fails the other's
tests. When a rule changes on purpose, update the case and both implementations together.
