/** One content model, two renderings: a branded, email-client-safe HTML part and a clean plain-text part. */
export type Block =
  | { t: "p" | "small" | "quote"; v: string }
  | { t: "list"; v: string[] }
  | { t: "kv"; v: [string, string][] }
  | { t: "callout"; label: string; value: string; sub?: string };

export interface Mail { greeting: string; preheader: string; heading: string; blocks: Block[]; footer?: string }

const G = "#1B4332", INK = "#1D1D1F", MUTED = "#6E6E73";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rich = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>"); // **bold** only
const plain = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1");

const html = (b: Block): string => {
  switch (b.t) {
    case "p": return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${INK}">${rich(b.v)}</p>`;
    case "small": return `<p style="margin:0 0 16px;font-size:13px;line-height:1.5;color:${MUTED}">${rich(b.v)}</p>`;
    case "list": return `<ul style="margin:0 0 16px;padding:0 0 0 20px;font-size:15px;line-height:1.7;color:${INK}">${b.v.map((x) => `<li>${rich(x)}</li>`).join("")}</ul>`;
    case "quote": return `<blockquote style="margin:0 0 20px;padding:10px 16px;border-left:3px solid ${G};background:#FAFAFB;font-size:14px;line-height:1.55;color:#3A3A3C;white-space:pre-wrap">${esc(b.v)}</blockquote>`;
    case "kv": return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;border:1px solid #E8E8ED;border-radius:12px;border-collapse:separate">${b.v.map(([k, v]) => `<tr><td style="padding:10px 14px;font-size:13px;color:${MUTED};width:38%;border-bottom:1px solid #F0F0F3">${esc(k)}</td><td style="padding:10px 14px;font-size:14px;font-weight:600;color:${INK};border-bottom:1px solid #F0F0F3">${esc(v)}</td></tr>`).join("")}</table>`;
    case "callout": return `<div style="margin:0 0 20px;padding:18px 20px;background:#F1F8F3;border-radius:14px;text-align:center"><div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:${G};font-weight:600">${esc(b.label)}</div><div style="font-size:34px;font-weight:700;color:${G};line-height:1.2;margin-top:4px">${esc(b.value)}</div>${b.sub ? `<div style="font-size:13px;color:${MUTED};margin-top:2px">${esc(b.sub)}</div>` : ""}</div>`;
  }
};

const text = (b: Block): string => {
  switch (b.t) {
    case "p": case "small": return plain(b.v);
    case "list": return b.v.map((x) => `- ${plain(x)}`).join("\n");
    case "quote": return b.v.split("\n").map((l) => `  ${l}`).join("\n");
    case "kv": return b.v.map(([k, v]) => `${k}: ${v}`).join("\n");
    case "callout": return `${b.label.toUpperCase()}: ${b.value}${b.sub ? ` (${b.sub})` : ""}`;
  }
};

const SIGN = "Warm regards,\nGlowleaf Skincare Partnerships\nMumbai";
const FOOT = "Glowleaf Skincare · Mumbai. Not interested? Just reply and say so; if you'd rather not hear from us again, tell us and we'll stop right away.";

export function compose(m: Mail): { text: string; html: string } {
  const foot = m.footer ?? FOOT;
  const t = [m.greeting, ...m.blocks.map(text), SIGN].join("\n\n");
  const h = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.heading)}</title></head>
<body style="margin:0;padding:0;background:#F5F5F7;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F7"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E8E8ED;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Helvetica,Arial,sans-serif">
<tr><td style="background:${G};padding:22px 28px"><div style="font-size:20px;font-weight:700;letter-spacing:-.01em;color:#FFFFFF">Glowleaf</div><div style="font-size:11px;letter-spacing:.16em;color:#B7D7C3;margin-top:2px">SKINCARE</div></td></tr>
<tr><td style="padding:30px 28px 8px"><h1 style="margin:0 0 18px;font-size:24px;line-height:1.25;letter-spacing:-.02em;color:${INK}">${esc(m.heading)}</h1><p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${INK}">${esc(m.greeting)}</p>${m.blocks.map(html).join("")}<p style="margin:8px 0 24px;font-size:15px;line-height:1.6;color:${INK}">Warm regards,<br><b>Glowleaf Skincare Partnerships</b><br><span style="color:${MUTED}">Mumbai</span></p></td></tr>
<tr><td style="background:#FAFAFB;padding:16px 28px;border-top:1px solid #F0F0F3;font-size:12px;line-height:1.5;color:${MUTED}">${esc(foot)}</td></tr>
</table></td></tr></table></body></html>`;
  return { text: t, html: h };
}
