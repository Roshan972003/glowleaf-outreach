const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const word = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`); // RFC 2047

export interface MimeIn { from: string; to: string; subject: string; body: string; inReplyTo?: string; references?: string[] }

/** RFC 2822 message, base64url-encoded for gmail.users.messages.send. */
export function buildRaw(m: MimeIn): string {
  const h = [`From: ${m.from}`, `To: ${m.to}`, `Subject: ${word(m.subject)}`, "MIME-Version: 1.0", 'Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64"];
  if (m.inReplyTo) h.push(`In-Reply-To: ${m.inReplyTo}`);
  if (m.references?.length) h.push(`References: ${m.references.join(" ")}`);
  const body = (b64(m.body).match(/.{1,76}/g) ?? []).join("\r\n");
  return Buffer.from(`${h.join("\r\n")}\r\n\r\n${body}`, "utf8").toString("base64url");
}
