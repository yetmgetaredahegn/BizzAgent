"""Domain errors. Services raise them; ``main`` maps them to the API error shape."""


class DomainError(Exception):
    """``code`` is stable and translated by the client. ``status`` is the HTTP status."""

    def __init__(self, code: str, status: int = 422) -> None:
        super().__init__(code)
        self.code = code
        self.status = status


def not_found() -> DomainError:
    return DomainError("not_found", 404)


def forbidden() -> DomainError:
    return DomainError("forbidden_action", 403)
