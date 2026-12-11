export type State = "AWAITING_REPLY" | "CONFIRMED" | "DECLINED" | "NO_RESPONSE" | "ESCALATED";
export const TERMINAL: State[] = ["CONFIRMED", "DECLINED", "NO_RESPONSE", "ESCALATED"];
export type Intent = "accept" | "counter" | "decline" | "unclear" | "opt_out" | "out_of_scope";

export interface Creator { creator_id: string; name: string; email: string; niche: string; standard_fee: number; max_fee: number }
export interface Invitation { invite_id: string; creator_id: string; campaign: string; deliverables: string; post_deadline: string; manager_email: string }

export interface Thread {
  invite_id: string;
  creator: Creator;
  inv: Invitation;
  state: State;
  current_offer: number;
  agreed_fee: number | null;
  counter_used: boolean;
  clarification_used: boolean;
  reminder_used: boolean;
  do_not_contact: boolean;
  note?: string;
  why?: string;           // plain-English reason for the latest decision (shown in the UI)
  threadId?: string;      // Gmail thread
  refs?: string[];        // RFC Message-IDs in order, for In-Reply-To/References
  lastOutAt?: string;     // last email sent to the creator (silence timer)
  batch_id?: string;      // which upload (campaign) this invitation belongs to
}

export interface Classification { intent: Intent; proposed_fee: number | null; scope_issue: string | null }

export interface Email {
  id: number;
  at: string;
  direction: "out" | "in";
  invite_id: string | null;
  to: string;
  from: string;
  subject: string;
  body: string;
  smtp?: "sent" | "failed" | "skipped";
  via?: "gmail" | "smtp" | "sim";
  gmailId?: string;
  threadId?: string;
  messageId?: string;
  html?: string;
  batch_id?: string;
  stateAfter?: State;     // thread state right after this email was sent
  smtpError?: string;
}
export type Draft = Pick<Email, "to" | "subject" | "body" | "invite_id" | "html">;

export interface Batch {
  id: string;
  createdAt: string;
  status: "ACTIVE" | "ABORTED";
  errors: ValidationError[];
  report: string;
  summarySent: boolean;
  demo?: boolean; // built-in demo data: the dashboard says so and offers to clear it
  tokens: number;
  threads: Thread[];
}
export interface ValidationError { sheet: string; row: number | null; field: string; message: string }

export interface Settings { host: string; port: number; secure: boolean; user: string; pass: string; from: string }
export interface GoogleAuth { client_id: string; client_secret: string; access_token: string; refresh_token: string; expiry_date: number; connected_email: string; state: string; expired?: boolean }
export interface AuditEntry { id: number; at: string; kind: "IGNORED" | "VERIFIED" | "LOCKED"; sender: string; subject: string; invite_id?: string; detail: string }
export type SilenceMode = "manual" | "2min" | "45min";
export interface DB {
  batches: Batch[]; emails: Email[]; doNotContact: string[]; settings: Settings; nextId: number;
  google: GoogleAuth; mode: "live" | "sim"; silence: SilenceMode; seen: string[]; // seen = Gmail message ids already handled
  lastScanAt?: string; // when the server-side scanner last ran
  ignored: string[]; audit: AuditEntry[]; ignoredCount: number; // non-roster mail: never fetched in full, never answered
}
