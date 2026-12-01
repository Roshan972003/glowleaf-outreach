/** Strip quoted history + signatures so old fee numbers in quoted text are never classified. */
export function stripQuoted(raw: string): string {
  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^-- ?$/.test(l)) break;                                                        // signature
    if (/^\s*-{2,}\s*(original message|forwarded message)\s*-{2,}\s*$/i.test(l)) break; // Outlook
    if (/^\s*_{10,}\s*$/.test(l)) break;                                                // Outlook separator
    if (/^\s*On\s/i.test(l) && /^\s*On\s[\s\S]{0,300}?wrote:/i.test(lines.slice(i, i + 3).join(" "))) break; // Gmail / Apple Mail
    if (/^\s*From:\s/i.test(l) && lines.slice(i + 1, i + 5).some((x) => /^\s*(Sent|Date):/i.test(x))) break;  // Outlook header block
    if (/^\s*>/.test(l)) continue;
    if (/^\s*Sent from my /i.test(l)) continue;
    out.push(l);
  }
  return out.join("\n").trim();
}

export function htmlToText(h: string): string {
  return h
    .replace(/<div class="gmail_quote[\s\S]*$/i, "")
    .replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "")
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&");
}
