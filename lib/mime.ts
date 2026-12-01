const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const wrap = (s: string) => (b64(s).match(/.{1,76}/g) ?? []).join("\r\n");
const word = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`); // RFC 2047

export interface MimeIn { from: string; to: string; subject: string; body: string; html?: string; inReplyTo?: string; references?: string[] }

/** RFC 2822 message (multipart/alternative when html is given), base64url-encoded for gmail.users.messages.send. */
export function buildRaw(m: MimeIn): string {
  const h = [`From: ${m.from}`, `To: ${m.to}`, `Subject: ${word(m.subject)}`, "MIME-Version: 1.0"];
  if (m.inReplyTo) h.push(`In-Reply-To: ${m.inReplyTo}`);
  if (m.references?.length) h.push(`References: ${m.references.join(" ")}`);
  const part = (type: string, s: string) => `Content-Type: ${type}; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(s)}`;
  let out: string;
  if (m.html) {
    const bd = `glowleaf_${Math.random().toString(36).slice(2)}`;
    h.push(`Content-Type: multipart/alternative; boundary="${bd}"`);
    out = `${h.join("\r\n")}\r\n\r\n--${bd}\r\n${part("text/plain", m.body)}\r\n--${bd}\r\n${part("text/html", m.html)}\r\n--${bd}--`;
  } else out = `${h.join("\r\n")}\r\n${part("text/plain", m.body)}`;
  return Buffer.from(out, "utf8").toString("base64url");
}
