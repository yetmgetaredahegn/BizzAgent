"""A model server on localhost that speaks both formats. Tests queue its answers."""

import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

SUMS = {"answers": [8, 7, 6, 8, 7, 6, 8, 7, 6]}
GOOD_KEY = "sk-fictional-key-1234"


class FakeModel:
    def __init__(self) -> None:
        self.replies: list[Any] = []
        self.requests: list[dict[str, Any]] = []
        self.refuse_schema = False
        self.refuse_key_like_gemini = False
        self.stop_reason = "end_turn"
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_: object) -> None: ...

            def send(self, status: int, body: object) -> None:
                data = json.dumps(body).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def authorised(self) -> bool:
                sent = self.headers.get("x-api-key") or self.headers.get("authorization", "")
                if sent.removeprefix("Bearer ") == GOOD_KEY:
                    return True
                error = {"type": "authentication_error", "message": "bad"}
                self.send(401, {"type": "error", "error": error})
                return False

            def do_GET(self) -> None:
                if self.authorised():
                    ids = ["claude-opus-5-6", "models/tiny"]
                    self.send(200, {"data": [{"id": i, "type": "model"} for i in ids]})

            def do_POST(self) -> None:
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if not self.authorised():
                    return
                fake.requests.append(body)
                if fake.refuse_key_like_gemini:
                    self.send(400, [{"error": {"message": "Please pass a valid API key"}}])
                    return
                if fake.refuse_schema and "response_format" in body:
                    self.send(400, {"error": {"message": "no schema support"}})
                    return
                reply = fake.replies.pop(0) if fake.replies else SUMS
                text = reply if isinstance(reply, str) else json.dumps(reply)
                if self.path.endswith("/messages"):
                    self.send(
                        200,
                        {
                            "id": "msg_1",
                            "type": "message",
                            "role": "assistant",
                            "model": body["model"],
                            "content": [{"type": "text", "text": text}],
                            "stop_reason": fake.stop_reason,
                            "stop_sequence": None,
                            "usage": {"input_tokens": 1, "output_tokens": 1},
                        },
                    )
                else:
                    self.send(200, {"choices": [{"message": {"content": text}}]})

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.root = f"http://127.0.0.1:{self.server.server_port}"
        self.url = f"{self.root}/v1"
        # A short poll keeps close() from waiting half a second in every test.
        threading.Thread(target=self.server.serve_forever, args=(0.01,), daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
