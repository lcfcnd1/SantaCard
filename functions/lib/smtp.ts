import { connect } from "cloudflare:sockets";
import type { Env } from "../env";

export async function sendEmail(
  env: Env,
  message: { to: string; subject: string; html: string; text: string },
) {
  const user = env.GMAIL_USER?.trim();
  const pass = env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
  if (!user || !pass) {
    console.log(`EMAIL\nTo: ${message.to}\nSubject: ${message.subject}\n${message.text}`);
    return { delivered: false as const };
  }

  let socket = connect({ hostname: "smtp.gmail.com", port: 465 }, { secureTransport: "on" });
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let pending = "";

  async function readResponse() {
    let text = "";
    while (true) {
      if (!pending.includes("\n")) {
        const { value, done } = await reader.read();
        if (done) break;
        pending += decoder.decode(value, { stream: true });
      }
      const index = pending.indexOf("\n");
      if (index < 0) continue;
      const line = pending.slice(0, index).replace(/\r$/, "");
      pending = pending.slice(index + 1);
      text += `${line}\n`;
      if (/^\d{3} /.test(line)) return { code: Number(line.slice(0, 3)), text };
    }
    throw new Error("SMTP cerró la conexión");
  }

  async function command(line: string, expected: number[]) {
    await writer.write(encoder.encode(`${line}\r\n`));
    const response = await readResponse();
    if (!expected.includes(response.code)) {
      throw new Error(`SMTP ${response.code}: ${response.text}`);
    }
  }

  try {
    const greeting = await readResponse();
    if (greeting.code !== 220) throw new Error(greeting.text);
    await command("EHLO santa-card", [250]);
    const auth = btoa(`\u0000${user}\u0000${pass}`);
    await command(`AUTH PLAIN ${auth}`, [235]);
    await command(`MAIL FROM:<${user}>`, [250]);
    await command(`RCPT TO:<${message.to}>`, [250]);
    await command("DATA", [354]);
    const payload = buildMessage(user, message);
    await writer.write(encoder.encode(`${payload}\r\n.\r\n`));
    const accepted = await readResponse();
    if (accepted.code !== 250) throw new Error(accepted.text);
    await command("QUIT", [221]);
    return { delivered: true as const };
  } finally {
    try {
      writer.releaseLock();
      reader.releaseLock();
      socket.close();
    } catch {
      /* ya cerrado */
    }
  }
}

function buildMessage(from: string, message: { to: string; subject: string; html: string; text: string }) {
  const boundary = `santa-${crypto.randomUUID()}`;
  const name = `=?UTF-8?B?${utf8Base64("Papá Noel")}?=`;
  const subject = `=?UTF-8?B?${utf8Base64(message.subject)}?=`;
  const lines = [
    `From: ${name} <${from}>`,
    `To: ${message.to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    dotStuff(message.text),
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "",
    dotStuff(message.html),
    `--${boundary}--`,
  ];
  return lines.join("\r\n");
}

function dotStuff(value: string) {
  return value
    .replace(/\r?\n/g, "\r\n")
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
}

function utf8Base64(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
