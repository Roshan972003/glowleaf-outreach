import * as XLSX from "xlsx";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MAX_IMPORT = 40; // uploads send emails one by one inside a 60 s serverless limit

/** Valid, de-duplicated email addresses found anywhere in a workbook (an "email" column, or a plain first column). */
export function extractEmailList(buf: Buffer | ArrayBuffer | Uint8Array): string[] {
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(buf, { type: "buffer" }); } catch { return []; }
  const out: string[] = [];
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, blankrows: false }) as unknown[][];
    if (!rows.length) continue;
    const named = rows[0].findIndex((c) => /e-?mail/i.test(String(c ?? "")));
    const col = named >= 0 ? named : 0;
    for (const r of named >= 0 ? rows.slice(1) : rows) { const v = String(r[col] ?? "").trim().toLowerCase(); if (EMAIL.test(v)) out.push(v); }
  }
  return [...new Set(out)].slice(0, 500);
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
/** "riya.kapoor42@x.com" -> "Riya Kapoor" */
export const nameFrom = (email: string, i: number) => email.split("@")[0].replace(/\d+/g, " ").split(/[._\-+\s]+/).filter(Boolean).map(cap).join(" ") || `Creator ${i + 1}`;

export interface ImportForm { emails: string[]; campaign: string; deliverables: string; post_deadline: string; standard_fee: number; max_fee: number; manager_email: string }

/** A standard two-sheet workbook, so everything downstream (validation, outreach, negotiation) is unchanged. */
export function workbookFromEmails(f: ImportForm): Buffer {
  const id = (p: string, i: number) => `${p}${String(i + 1).padStart(3, "0")}`;
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([["creator_id", "name", "email", "niche", "standard_fee", "max_fee"], ...f.emails.map((e, i) => [id("C", i), nameFrom(e, i), e, "Creator", f.standard_fee, f.max_fee])]), "Creators");
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"], ...f.emails.map((_, i) => [id("INV-", i), id("C", i), f.campaign, f.deliverables, f.post_deadline, f.manager_email])]), "Invitations");
  return XLSX.write(w, { type: "buffer", bookType: "xlsx" }) as Buffer;
}
