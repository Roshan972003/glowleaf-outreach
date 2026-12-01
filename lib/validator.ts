import * as XLSX from "xlsx";
import type { Creator, Invitation, ValidationError } from "./types";

const CREATOR_COLS = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"];
const INVITE_COLS = ["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"];
export const MAX_ROWS = 2000;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const str = (v: unknown) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());
const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = str(v).replace(/[₹,\s]|rs\.?|inr/gi, "");
  return s !== "" && Number.isFinite(Number(s)) ? Number(s) : null;
};

export interface Parsed { ok: boolean; errors: ValidationError[]; creators: Creator[]; invites: Invitation[] }

export function parseWorkbook(buf: Buffer | ArrayBuffer | Uint8Array): Parsed {
  const errors: ValidationError[] = [];
  const err = (sheet: string, row: number | null, field: string, message: string) => errors.push({ sheet, row, field, message });
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(buf, { type: "buffer", cellDates: true }); }
  catch { return { ok: false, errors: [{ sheet: "-", row: null, field: "-", message: "File is not a readable Excel workbook." }], creators: [], invites: [] }; }

  const rows = (name: string, cols: string[]) => {
    const ws = wb.Sheets[name];
    if (!ws) { err(name, null, "-", `Missing required sheet "${name}".`); return null; }
    const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });
    const header = (XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 })[0] || []).map((h) => str(h));
    if (data.length > MAX_ROWS) { err(name, null, "-", `Too many rows (${data.length}). The limit is ${MAX_ROWS}.`); return null; }
    const missing = cols.filter((c) => !header.includes(c));
    missing.forEach((c) => err(name, 1, c, `Missing required column "${c}".`));
    return missing.length ? null : data;
  };

  const cRows = rows("Creators", CREATOR_COLS);
  const iRows = rows("Invitations", INVITE_COLS);
  const creators: Creator[] = [];
  const invites: Invitation[] = [];

  cRows?.forEach((r, i) => {
    const row = i + 2;
    const c = { creator_id: str(r.creator_id), name: str(r.name), email: str(r.email), niche: str(r.niche), standard_fee: num(r.standard_fee), max_fee: num(r.max_fee) };
    if (!c.creator_id) err("Creators", row, "creator_id", "creator_id is blank.");
    if (!EMAIL.test(c.email)) err("Creators", row, "email", c.email ? `Invalid email "${c.email}".` : "Email is blank.");
    if (c.standard_fee == null || c.standard_fee <= 0) err("Creators", row, "standard_fee", "standard_fee is missing or not a positive number.");
    if (c.max_fee == null || c.max_fee <= 0) err("Creators", row, "max_fee", "max_fee is missing or not a positive number.");
    if (c.standard_fee != null && c.max_fee != null && c.standard_fee > c.max_fee) err("Creators", row, "standard_fee", `standard_fee (${c.standard_fee}) is greater than max_fee (${c.max_fee}).`);
    if (c.creator_id && creators.some((x) => x.creator_id === c.creator_id)) err("Creators", row, "creator_id", `Duplicate creator_id "${c.creator_id}".`);
    creators.push(c as Creator);
  });

  iRows?.forEach((r, i) => {
    const row = i + 2;
    const v = { invite_id: str(r.invite_id), creator_id: str(r.creator_id), campaign: str(r.campaign), deliverables: str(r.deliverables), post_deadline: str(r.post_deadline), manager_email: str(r.manager_email) };
    if (!v.invite_id) err("Invitations", row, "invite_id", "invite_id is blank.");
    else if (invites.some((x) => x.invite_id === v.invite_id)) err("Invitations", row, "invite_id", `Duplicate invite_id "${v.invite_id}".`);
    if (cRows && !creators.some((c) => c.creator_id === v.creator_id)) err("Invitations", row, "creator_id", `creator_id "${v.creator_id}" does not exist in Creators.`);
    if (!EMAIL.test(v.manager_email)) err("Invitations", row, "manager_email", v.manager_email ? `Invalid manager_email "${v.manager_email}".` : "manager_email is blank.");
    invites.push(v);
  });

  if (iRows && iRows.length === 0) err("Invitations", null, "-", "Invitations sheet has no rows.");
  return { ok: errors.length === 0, errors, creators, invites };
}

export function errorReport(errors: ValidationError[]): string {
  return [`Creator outreach aborted: ${errors.length} validation error(s). No emails were sent.`, ...errors.map((e) => `- ${e.sheet}${e.row ? ` row ${e.row}` : ""} [${e.field}]: ${e.message}`)].join("\n");
}
