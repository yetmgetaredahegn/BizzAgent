/* A small mail server for the tests: STARTTLS with a throwaway certificate, like a real provider. It keeps what it gets. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { TLSSocket } from "node:tls";

/** Returns the certificate the sender has to trust, and `last(address)`: the newest mail to it. */
export function startMail(dir, port) {
  const [key, cert] = [join(dir, "mail.key"), join(dir, "mail.crt")];
  execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-keyout", key, "-out", cert, "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
  const secret = { key: readFileSync(key), cert: readFileSync(cert) };
  const box = new Map();

  function talk(socket, encrypted) {
    let buffer = "";
    let to = "";
    let reading = false;
    const say = (line) => socket.write(`${line}\r\n`);
    socket.on("error", () => socket.destroy());
    socket.on("data", function onData(chunk) {
      buffer += chunk.toString("utf8");
      for (;;) {
        const end = buffer.indexOf(reading ? "\r\n.\r\n" : "\r\n");
        if (end < 0) return;
        const text = buffer.slice(0, end);
        buffer = buffer.slice(end + (reading ? 5 : 2));
        if (reading) {
          reading = false;
          box.set(to, text);
          say("250 kept");
          continue;
        }
        const command = text.toUpperCase();
        if (command.startsWith("EHLO")) say(encrypted ? "250 localhost" : "250-localhost\r\n250 STARTTLS");
        else if (command === "STARTTLS" && !encrypted) {
          socket.off("data", onData);
          say("220 go");
          return talk(new TLSSocket(socket, { isServer: true, ...secret }), true);
        } else if (command === "QUIT") return void socket.end("221 bye\r\n");
        // Nothing about a person may travel in the clear.
        else if (!encrypted) say("530 STARTTLS first");
        else if (command.startsWith("RCPT TO:")) {
          to = /<(.+)>/.exec(text)[1].toLowerCase();
          say("250 ok");
        } else if (command === "DATA") {
          reading = true;
          say("354 go on");
        } else say("250 ok");
      }
    });
  }

  const server = createServer((socket) => {
    socket.write("220 localhost\r\n");
    talk(socket, false);
  }).listen(port, "127.0.0.1");
  return { cert, last: (address) => box.get(address), close: () => server.close() };
}
