// A mail server inside a test: plain SMTP on a free port of 127.0.0.1, without signing in. It keeps
// each mail's text and can refuse every recipient. Nothing leaves the machine.
import { createServer, type AddressInfo, type Socket } from "node:net";

export type FakeMailServer = {
  port: number;
  /** The headers and the body of each mail, in the order they came. */
  mails: string[];
  close: () => Promise<void>;
};

/** Starts it; `recipientReply` answers every recipient, such as a refusal starting with 550. */
export async function startFakeMailServer(recipientReply = "250 OK"): Promise<FakeMailServer> {
  const mails: string[] = [];
  const connections = new Set<Socket>();
  const mailServer = createServer((connection) => {
    connections.add(connection);
    connection.once("close", () => connections.delete(connection));
    // A client that goes away without a goodbye is no failure of the test.
    connection.on("error", () => connection.destroy());
    connection.setEncoding("utf8");
    let received = "";
    let mailLines: string[] | null = null;

    const answerLine = (line: string) => {
      if (mailLines !== null) {
        if (line === ".") {
          mails.push(mailLines.join("\n"));
          mailLines = null;
          connection.write("250 OK\r\n");
        } else {
          mailLines.push(line);
        }
        return;
      }
      const command = line.split(" ")[0]?.toUpperCase();
      if (command === "RCPT") {
        connection.write(`${recipientReply}\r\n`);
      } else if (command === "DATA") {
        mailLines = [];
        connection.write("354 Go on\r\n");
      } else if (command === "QUIT") {
        connection.end("221 Goodbye\r\n");
      } else {
        connection.write("250 OK\r\n");
      }
    };

    connection.on("data", (text) => {
      received += String(text);
      const lines = received.split("\r\n");
      received = lines.pop() ?? "";
      for (const line of lines) {
        answerLine(line);
      }
    });
    connection.write("220 fake mail server\r\n");
  });
  await new Promise<void>((resolve) => mailServer.listen(0, "127.0.0.1", resolve));
  return {
    port: (mailServer.address() as AddressInfo).port,
    mails,
    close: () =>
      new Promise((resolve) => {
        mailServer.close(() => resolve());
        for (const connection of connections) {
          connection.destroy();
        }
      }),
  };
}

/** The plain text part of a mail, with its encoding undone. */
export function plainTextOf(mail: string): string {
  const part = mail
    .split("\n--")
    .map((text) => {
      const headersEnd = text.indexOf("\n\n");
      return { headers: text.slice(0, headersEnd), body: text.slice(headersEnd + 2) };
    })
    .find(({ headers }) => headers.includes("Content-Type: text/plain"));
  if (part === undefined) {
    throw new Error("the mail has no plain text part");
  }
  if (part.headers.includes("Content-Transfer-Encoding: base64")) {
    return Buffer.from(part.body, "base64").toString("utf8");
  }
  if (part.headers.includes("Content-Transfer-Encoding: quoted-printable")) {
    // `=` ends a line that goes on, or stands before a byte's two digits.
    const encodedBytes = part.body
      .replaceAll("=\n", "")
      .replace(/%/g, "%25")
      .replace(/=([0-9A-F]{2})/g, "%$1");
    return decodeURIComponent(encodedBytes);
  }
  return part.body;
}
