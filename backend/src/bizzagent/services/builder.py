"""The Builder slice: journey, validation, setup (docs/product/slice-builder.md).

Verdicts come from ``rules``, numbers from ``calc`` and legal statements from
``knowledge``. This module loads the facts and stores the answers.
"""

from datetime import date, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from bizzagent import calc
from bizzagent.db import models as m
from bizzagent.db.session import read_session, write_session
from bizzagent.errors import DomainError, forbidden
from bizzagent.knowledge import Entry, get_entry
from bizzagent.rules import designation as dz
from bizzagent.rules import journey as jr
from bizzagent.rules import validation as val
from bizzagent.rules.outreach import follow_up_on
from bizzagent.rules.readiness import CRITERIA, readiness
from bizzagent.services.scope import Scope, record, scope_for

MAX_IDEA = 1000
MILESTONES = ("registered", "designation_applied", "designation_decided")
DESIGNATION_FACTS = (
    "voluntary",
    "unregistered",
    "directive",
    "documents",
    "response_time",
    "validity",
    "appeal",
)
AFTER_DESIGNATION_FACTS = ("reports", "report_changes", "grants_not_taxed")

# --- validation -------------------------------------------------------------


def _rounds(session: Session, workspace_id: str) -> list[tuple[m.Round, list[m.EvidenceRow]]]:
    rounds = session.scalars(
        select(m.Round).where(m.Round.workspace_id == workspace_id).order_by(m.Round.n)
    ).all()
    evidence = session.scalars(
        select(m.EvidenceRow)
        .where(m.EvidenceRow.workspace_id == workspace_id)
        .order_by(m.EvidenceRow.seq)
    ).all()
    return [(r, [e for e in evidence if e.round_id == r.id]) for r in rounds]


def _criteria(rows: list[dict[str, Any]]) -> list[val.Criterion]:
    return [
        val.Criterion(c["id"], c["signal"], c["minCount"], c["of"], c.get("minBirr")) for c in rows
    ]


def _judge(round_: m.Round, evidence: list[m.EvidenceRow], max_rounds: int) -> val.VerdictResult:
    result = val.verdict(
        _criteria(round_.criteria),
        [val.Evidence(e.problem, e.pay_birr) for e in evidence],
        round_.n,
        max_rounds,
    )
    if round_.confirmed_at is None:  # No confirmed pass marks, no verdict.
        return val.VerdictResult("not_enough_evidence", result.criteria)
    return result


def _can_start_round(verdict: val.Verdict, n: int, max_rounds: int) -> bool:
    return verdict == "pivot" and n < max_rounds


def _validation_view(session: Session, scope: Scope) -> dict[str, Any]:
    ws = scope.workspace
    views = []
    verdict: val.Verdict = "not_enough_evidence"
    n = 1
    for round_, evidence in _rounds(session, ws.id):
        result = _judge(round_, evidence, ws.max_rounds)
        verdict, n = result.verdict, round_.n
        by_id = {c["id"]: c for c in round_.criteria}
        views.append(
            {
                "n": round_.n,
                "segment": round_.segment,
                "thresholds": {
                    "criteria": round_.criteria,
                    "confirmedAt": round_.confirmed_at,
                },
                "evidence": [
                    {
                        "id": e.id,
                        "at": e.at,
                        "who": e.who,
                        "problem": e.problem,
                        "payBirr": e.pay_birr,
                        "note": e.note,
                        "loggedBy": e.logged_by,
                    }
                    for e in evidence
                ],
                "outcomes": [
                    {
                        "id": c.id,
                        "status": c.status,
                        "yes": c.yes,
                        "logged": c.logged,
                        "needed": c.needed,
                        "of": c.of,
                        "signal": by_id[c.id]["signal"],
                        "minBirr": by_id[c.id].get("minBirr"),
                    }
                    for c in result.criteria
                ],
                "verdict": result.verdict,
                "locked": bool(evidence),
            }
        )
    return {
        "idea": ws.idea,
        "maxRounds": ws.max_rounds,
        "rounds": views,
        "canManage": scope.can_manage,
        "canLog": scope.can_log,
        "canStartRound": _can_start_round(verdict, n, ws.max_rounds),
    }


def validation(user_id: str, workspace_id: str) -> dict[str, Any]:
    with read_session() as session:
        return _validation_view(session, scope_for(session, user_id, workspace_id))


def set_idea(user_id: str, workspace_id: str, idea: str) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        scope.workspace.idea = idea
        record(session, scope, "idea_saved")
        return _validation_view(session, scope)


def set_thresholds(
    user_id: str,
    workspace_id: str,
    criteria: list[dict[str, Any]],
    max_rounds: int | None,
    segment: str | None = None,
) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        rounds = _rounds(session, workspace_id)
        round_, evidence = rounds[-1]
        if evidence:
            raise DomainError("thresholds_locked", 409)
        # The number of rounds is a promise made before the first interview.
        limit = scope.workspace.max_rounds
        if len(rounds) == 1 and max_rounds is not None:
            limit = max_rounds
        rows = [
            {
                "id": f"c{i + 1}",
                "signal": c["signal"],
                "minCount": c["minCount"],
                "of": c["of"],
                **({"minBirr": c.get("minBirr")} if c["signal"] == "pay" else {}),
            }
            for i, c in enumerate(criteria)
        ]
        if val.validate_criteria(_criteria(rows), limit) != "ok":
            raise DomainError("invalid_thresholds")
        scope.workspace.max_rounds = limit
        round_.criteria = rows
        if segment is not None:
            round_.segment = segment
        round_.confirmed_at = None
        return _validation_view(session, scope)


def confirm_thresholds(user_id: str, workspace_id: str) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        round_, _ = _rounds(session, workspace_id)[-1]
        if round_.confirmed_at is None:
            check = val.validate_criteria(_criteria(round_.criteria), scope.workspace.max_rounds)
            if check != "ok":
                raise DomainError("invalid_thresholds")
            round_.confirmed_at = m.now()
            record(session, scope, "thresholds_confirmed", round=round_.n)
        return _validation_view(session, scope)


def log_evidence(
    user_id: str, workspace_id: str, *, who: str, problem: bool, pay_birr: float | None, note: str
) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_log()
        round_, evidence = _rounds(session, workspace_id)[-1]
        if round_.confirmed_at is None:
            raise DomainError("thresholds_not_confirmed", 409)
        full = len(evidence) >= max(c["of"] for c in round_.criteria)
        verdict = _judge(round_, evidence, scope.workspace.max_rounds).verdict
        if full or verdict != "not_enough_evidence":
            raise DomainError("round_full", 409)
        session.add(
            m.EvidenceRow(
                workspace_id=workspace_id,
                round_id=round_.id,
                seq=len(evidence) + 1,
                who=who,
                problem=problem,
                pay_birr=pay_birr,
                note=note,
                logged_by=scope.user.name,
            )
        )
        session.flush()
        record(session, scope, "interview_logged", round=round_.n, n=len(evidence) + 1)
        return _validation_view(session, scope)


def start_round(user_id: str, workspace_id: str, segment: str) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        round_, evidence = _rounds(session, workspace_id)[-1]
        limit = scope.workspace.max_rounds
        if not _can_start_round(_judge(round_, evidence, limit).verdict, round_.n, limit):
            raise DomainError("round_not_pivot", 409)
        session.add(
            m.Round(
                workspace_id=workspace_id,
                n=round_.n + 1,
                segment=segment,
                criteria=[dict(c) for c in round_.criteria],
            )
        )
        session.flush()
        record(session, scope, "round_started", round=round_.n + 1)
        return _validation_view(session, scope)


# --- setup ------------------------------------------------------------------


def months_between(start: date, end: date) -> int:
    """Whole months; a part month is not counted."""
    months = (end.year - start.year) * 12 + end.month - start.month - (end.day < start.day)
    return max(months, 0)


def add_working_days(start: date, days: int) -> date:
    """Monday to Friday. Public holidays are not known here, so the real date can be later."""
    current = start
    while days > 0:
        current += timedelta(days=1)
        if current.weekday() < 5:
            days -= 1
    return current


def _years_after(start: date, years: int) -> date:
    try:
        return start.replace(year=start.year + years)
    except ValueError:  # 29 February
        return start.replace(year=start.year + years, day=28)


def _equity_view(ws: m.Workspace, today: date) -> dict[str, Any]:
    plan = ws.equity or {
        "founders": [],
        "vestMonths": 48,
        "cliffMonths": 12,
        "startedAt": today.isoformat(),
    }
    founders = plan["founders"]
    elapsed = months_between(date.fromisoformat(plan["startedAt"]), today)
    split = (
        calc.equity_split([f["pct"] for f in founders])
        if founders
        else calc.CalcResult(0, "percent", [], ["calc.warn.sharesNot100"])
    )
    return {
        "plan": plan,
        "split": split,
        "vested": [
            {
                "name": f["name"],
                "pct": f["pct"],
                "vestedPct": calc.vested_percent(plan["vestMonths"], plan["cliffMonths"], elapsed),
            }
            for f in founders
        ],
    }


def _entry(name: str) -> Entry:
    entry = get_entry(f"et.startup.{name}")
    if entry is None:
        raise LookupError(f"pack entry et.startup.{name} is missing")
    return entry


def _citation(entry: Entry, today: date) -> dict[str, Any]:
    source = entry.sources[0]
    return {
        "title": source.title,
        "origin": source.url.host,
        "url": str(source.url),
        "retrieved": source.retrieved_at,
        "excerpt": source.excerpt,
        "verified": entry.verified,
        "stale": entry.stale(today),
        "demo": False,
    }


def _fact(name: str, today: date) -> dict[str, Any]:
    entry = _entry(name)
    return {
        "id": name,
        "title": entry.title["en"],
        "body": entry.body["en"],
        "citation": _citation(entry, today),
    }


def _designation_passes(answers: dict[str, Any], today: date) -> dict[str, bool | None]:
    """Compare the builder's own answers with the numbers in the pack. None: not answered."""
    pct = answers.get("founderPct")
    public = answers.get("publicCompany")
    age: bool | None = None
    if answers.get("status") == "unregistered":
        age = True  # The age limit is for businesses that already have a licence.
    elif answers.get("status") == "licensed" and answers.get("establishedOn"):
        limit = int(_entry("age").params["max_years"])
        age = today <= _years_after(date.fromisoformat(answers["establishedOn"]), limit)
    return {
        "definition": answers.get("fitsDefinition"),
        "owner": answers.get("ownsProduct"),
        "founder_share": None
        if pct is None
        else pct >= _entry("founder_share").params["min_founder_pct"],
        "not_public": None if public is None else not public,
        "age": age,
    }


def _readiness_view(session: Session, ws: m.Workspace, today: date) -> dict[str, Any]:
    entry = _entry("early_stage")
    found = readiness(ws.readiness, entry.params)
    rounds = _rounds(session, ws.id)
    interviews = [e for _, evidence in rounds for e in evidence]
    return {
        "atMost": found.at_most,
        "passMark": found.pass_mark,
        "enough": found.enough,
        "missing": found.missing,
        "criteria": [
            {"id": c, "points": int(entry.params[c]), "evidence": ws.readiness.get(c, "")}
            for c in CRITERIA
        ],
        # What is already recorded here and could support the first and sixth criteria.
        "recorded": {
            "interviews": len(interviews),
            "withProblem": sum(e.problem for e in interviews),
            "rounds": sum(bool(evidence) for _, evidence in rounds),
        },
        "body": entry.body["en"],
        "citation": _citation(entry, today),
        "directive": str(entry.sources[1].url),
    }


def _designation_view(
    session: Session, ws: m.Workspace, milestones: list[m.MilestoneRow], today: date
) -> dict[str, Any]:
    passes = _designation_passes(ws.designation_answers, today)
    check = dz.check_designation(
        [
            dz.PackedCriterion(name, _entry(name).id, _entry(name).verified, passed)
            for name, passed in passes.items()
        ]
    )
    at = {row.kind: row.date for row in milestones}
    answer_by = None
    if "designation_applied" in at and "designation_decided" not in at:
        times = _entry("response_time").params
        days = int(times["check_days"] + times["working_days"])
        answer_by = add_working_days(at["designation_applied"], days)
    return {
        "result": check.result,
        "criteria": [
            {
                "id": c.id,
                "status": c.status,
                "passes": c.passes,
                "title": _entry(c.id).title["en"],
                "body": _entry(c.id).body["en"],
                "citation": _citation(_entry(c.id), today),
            }
            for c in check.criteria
        ],
        "unsourced": check.unsourced,
        "answers": ws.designation_answers,
        "facts": [_fact(n, today) for n in DESIGNATION_FACTS + AFTER_DESIGNATION_FACTS],
        "answerExpectedBy": answer_by,
        "readiness": _readiness_view(session, ws, today),
    }


def _milestones(session: Session, workspace_id: str) -> list[m.MilestoneRow]:
    return list(
        session.scalars(
            select(m.MilestoneRow)
            .where(m.MilestoneRow.workspace_id == workspace_id)
            .order_by(m.MilestoneRow.date)
        )
    )


def _milestone_dto(rows: list[m.MilestoneRow]) -> list[dict[str, Any]]:
    return [{"kind": r.kind, "date": r.date, "by": r.by} for r in rows]


def _setup_view(session: Session, scope: Scope, today: date) -> dict[str, Any]:
    rows = _milestones(session, scope.workspace.id)
    return {
        "legal": None,
        "launch": None,
        "equity": _equity_view(scope.workspace, today),
        "designation": _designation_view(session, scope.workspace, rows, today),
        "milestones": _milestone_dto(rows),
        "pack": None,
        "canManage": scope.can_manage,
    }


def setup(user_id: str, workspace_id: str) -> dict[str, Any]:
    with read_session() as session:
        return _setup_view(session, scope_for(session, user_id, workspace_id), m.now().date())


def set_equity(user_id: str, workspace_id: str, plan: dict[str, Any]) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        if plan["cliffMonths"] > plan["vestMonths"]:
            raise DomainError("invalid_equity")
        scope.workspace.equity = plan
        record(session, scope, "equity_saved")
        return _setup_view(session, scope, m.now().date())


def set_designation_answers(
    user_id: str, workspace_id: str, answers: dict[str, Any]
) -> dict[str, Any]:
    today = m.now().date()
    established = answers.get("establishedOn")
    if established and date.fromisoformat(established) > today:
        raise DomainError("invalid_date")
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        scope.workspace.designation_answers = {k: v for k, v in answers.items() if v is not None}
        record(session, scope, "designation_answers_saved")
        return _setup_view(session, scope, today)


def set_readiness(user_id: str, workspace_id: str, evidence: dict[str, str]) -> dict[str, Any]:
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        scope.workspace.readiness = {k: v for k, v in evidence.items() if v}
        record(session, scope, "readiness_saved")
        return _setup_view(session, scope, m.now().date())


def record_milestone(user_id: str, workspace_id: str, kind: str, on: date) -> dict[str, Any]:
    today = m.now().date()
    # The builder may already be on the next day (UTC+3), so allow one day ahead of UTC.
    if on > today + timedelta(days=1):
        raise DomainError("invalid_date")
    with write_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        scope.require_manage()
        at = {r.kind: r.date for r in _milestones(session, workspace_id)}
        applied = on if kind == "designation_applied" else at.get("designation_applied")
        decided = on if kind == "designation_decided" else at.get("designation_decided")
        if decided and (applied is None or decided < applied):
            raise DomainError("milestone_order", 409)
        session.merge(
            m.MilestoneRow(workspace_id=workspace_id, kind=kind, date=on, by=scope.user.name)
        )
        record(session, scope, "milestone_recorded", kind=kind)
        session.flush()
        return _setup_view(session, scope, today)


# --- journey ----------------------------------------------------------------


def _msg(msg: jr.Msg) -> dict[str, Any]:
    return {"id": msg.id, "vars": msg.vars}


def journey(user_id: str, workspace_id: str) -> dict[str, Any]:
    with read_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        ws = scope.workspace
        round_, evidence = _rounds(session, workspace_id)[-1]
        milestones = _milestones(session, workspace_id)
        # Only the caller's own private numbers, never a co-founder's.
        numbers = session.get(m.PersonalNumbers, user_id)
        leads = session.scalars(select(m.LeadRow).where(m.LeadRow.workspace_id == workspace_id))
        today = m.now().date()
        due_days = [
            (lead.status, follow_up_on(lead.status, lead.sent_count, lead.last_sent_on))  # type: ignore[arg-type]
            for lead in leads
        ]
    kinds = {r.kind for r in milestones}
    facts = jr.Facts(
        has_idea=bool(ws.idea.strip()),
        criteria_confirmed=round_.confirmed_at is not None,
        verdict=_judge(round_, evidence, ws.max_rounds).verdict,
        round_n=round_.n,
        logged=len(evidence),
        registered="registered" in kinds,
        designation_applied="designation_applied" in kinds,
        designation_decided="designation_decided" in kinds,
        runway_known=numbers is not None,
        has_leads=bool(due_days),
        has_customer=any(status == "customer" for status, _ in due_days),
        follow_ups_due=sum(day is not None and day <= today for _, day in due_days),
    )
    base = f"/w/{ws.id}"
    return {
        "steps": [
            {"id": s.id, "state": s.state, "detail": _msg(s.detail), "href": base + s.path}
            for s in jr.steps(facts)
        ],
        "nextActions": [
            {
                "id": a.id,
                "title": _msg(a.title),
                "why": _msg(a.why),
                "href": base + a.path,
                "skill": a.skill,
                "highlight": a.highlight,
            }
            for a in jr.next_actions(facts)
        ],
        "mission": None,
        "milestones": _milestone_dto(milestones),
        "runway": calc.runway(numbers.savings, numbers.monthly_spend) if numbers else None,
    }


def activity(user_id: str, workspace_id: str, limit: int | None = 100) -> list[dict[str, Any]]:
    with read_session() as session:
        scope_for(session, user_id, workspace_id)
        rows = session.scalars(
            select(m.ActivityRow)
            .where(m.ActivityRow.workspace_id == workspace_id)
            .order_by(m.ActivityRow.at.desc())
            .limit(limit)
        )
        return [
            {"id": r.id, "at": r.at, "actor": r.actor, "action": r.action, "details": r.details}
            for r in rows
        ]


# --- designation pack -------------------------------------------------------


#: Article 21(1) and 7(6) of the directive in plain words. The quotes are in the country pack.
STAGE_CRITERIA = {
    "problem": "A real problem or gap",
    "solution": "A solution to it",
    "team": "A document showing the founding team",
    "prototype": "A basic product or service people can test",
    "market": "A plan to enter the market and a first practical test",
    "pivot": "A change made because of market feedback",
    "funding": "Money secured, your own or from others",
}
APPLICATION_ITEMS = (
    "Why it is innovative, uses technology, can grow and changes its market",
    "Number of members, and the ID number of each founder and member",
    "A proposal that fits your stage: problem, solution, business model, market and growth",
    "A short presentation",
    "Evidence of what makes the product unique",
    "The founder's background, with funding and support received",
    "Evidence of your current stage",
    "A sworn statement",
)


def _cell(value: object) -> str:
    """One table cell or line of user text, with Markdown structure neutralised."""
    text = " ".join(str(value).split())
    for char in "\\`*_[]<>|#":
        text = text.replace(char, "\\" + char)
    return text


def designation_pack(user_id: str, workspace_id: str) -> str:
    """A Markdown summary the builder attaches or copies. BizzAgent never applies for them."""
    with read_session() as session:
        scope = scope_for(session, user_id, workspace_id)
        if not scope.can_manage:
            raise forbidden()
        view = _validation_view(session, scope)
        setup_view = _setup_view(session, scope, m.now().date())
        people = session.scalar(
            select(func.count())
            .select_from(m.Membership)
            .where(m.Membership.workspace_id == workspace_id)
        )
    designation = setup_view["designation"]
    lines = [
        f"# {_cell(scope.workspace.name)}: startup designation pack",
        "",
        f"Prepared on {m.now().date().isoformat()} (UTC) from facts entered in BizzAgent. "
        "Not legal advice. Check the current official form before you apply.",
        "",
        "## The idea",
        "",
        _cell(view["idea"]) or "Not written yet.",
        "",
        f"People in the workspace: {people}",
        "",
        "## Evidence from interviews",
        "",
    ]
    for r in view["rounds"]:
        lines.append(f"### Round {r['n']}: {_cell(r['segment']) or 'first group'}")
        lines.append("")
        lines += [
            f"- {'Has the problem' if o['signal'] == 'problem' else 'Would pay at least Br '}"
            f"{'' if o['signal'] == 'problem' else format(o['minBirr'], ',.0f') + ' a month'}: "
            f"{o['yes']} of {o['logged']} asked (pass mark {o['needed']} of {o['of']})"
            for o in r["outcomes"]
        ] or ["- No pass marks set."]
        lines.append(f"- Result: {r['verdict'].replace('_', ' ')}")
        lines.append("")
    lines += ["## Founders", ""]
    lines += [
        f"- {_cell(f['name'])}: {f['pct']:g} %" for f in setup_view["equity"]["plan"]["founders"]
    ] or ["Not entered yet."]
    lines += ["", "## Designation conditions", ""]
    for c in designation["criteria"]:
        answer = {True: "meets it", False: "does not meet it", None: "not answered"}[c["passes"]]
        lines += [
            f"- **{c['title']}**: {answer}, from the founder's own answer.",
            f"  Source: {c['citation']['title']}",
        ]
    ready = designation["readiness"]
    lines += ["", "## Evidence for the Early-Stage criteria", ""]
    lines += [
        f"- **{STAGE_CRITERIA[c['id']]}** (up to {c['points']} points): "
        f"{_cell(c['evidence']) or 'no evidence written yet'}"
        for c in ready["criteria"]
    ]
    lines += [
        "",
        f"With this evidence: at most {ready['atMost']} of 100 points. Pass mark: "
        f"{ready['passMark']}. The committee decides the points.",
        f"Source: Directive No. 1154/2026, Article 21(1), {ready['directive']}",
        "",
        "## What the application asks for",
        "",
        "From Directive No. 1154/2026, Article 7(6). Tick what you have ready.",
        "",
    ]
    lines += [f"- [ ] {item}" for item in APPLICATION_ITEMS]
    lines += ["", "## Good to know", ""]
    lines += [f"- {f['body']} ({f['citation']['title']})" for f in designation["facts"]]
    return "\n".join(lines) + "\n"
