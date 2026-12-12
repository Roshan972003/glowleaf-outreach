import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as XLSX from "xlsx";
import { classify, extractFee, fastClassify } from "../lib/classifier";
import { newThread, onReply, onSilence } from "../lib/stateMachine";
import { parseWorkbook } from "../lib/validator";
import { summary } from "../lib/templates";
import { DEMO_STEPS } from "../lib/demoScript";
import { demoWorkbook } from "../lib/demo";
import { sampleEmails } from "../lib/sample";

const creator = { creator_id: "C001", name: "Riya Kapoor", email: "r@x.com", niche: "Skincare", standard_fee: 10000, max_fee: 14000 };
const inv = { invite_id: "INV-001", creator_id: "C001", campaign: "Glow", deliverables: "1 Reel", post_deadline: "2026-12-15", manager_email: "m@x.com" };
const th = () => newThread(creator, inv);
const reply = (t = th(), text: string) => onReply(t, fastClassify(text), text);

test("fee extraction", () => {
  for (const [s, n] of [["12000", 12000], ["12,500", 12500], ["12.5k", 12500], ["₹14000", 14000], ["Rs. 9,000 please", 9000], ["1.2 lakh", 120000]] as const) assert.equal(extractFee(s), n, s);
  assert.equal(extractFee("1 reel and 2 stories by 15 Dec 2026"), null);
});

test("classifier intents", () => {
  assert.equal(fastClassify("Yes, happy to do it!").intent, "accept");
  assert.equal(fastClassify("Can you do 12k?").intent, "counter");
  assert.equal(fastClassify("Not interested, thanks").intent, "decline");
  assert.equal(fastClassify("Please don't email me again").intent, "opt_out");
  assert.equal(fastClassify("Would need 6 months exclusivity").scope_issue, "Exclusivity request");
  assert.equal(fastClassify("need paid ad usage rights").intent, "out_of_scope");
  assert.equal(fastClassify("hmm let me think").intent, "unclear");
});

test("accept locks offered fee", () => { const s = reply(th(), "Yes sure"); assert.equal(s.thread.state, "CONFIRMED"); assert.equal(s.thread.agreed_fee, 10000); });
test("counter <= max accepted at requested fee", () => { const s = reply(th(), "I'd like 13,500"); assert.equal(s.thread.agreed_fee, 13500); });
test("counter at exactly max accepted", () => assert.equal(reply(th(), "14000").thread.state, "CONFIRMED"));
test("counter > max: counter once at max then decline", () => {
  const t = th();
  const a = reply(t, "I need 20k");
  assert.equal(a.thread.state, "AWAITING_REPLY"); assert.equal(t.current_offer, 14000); assert.ok(t.counter_used);
  assert.match(a.drafts[0].subject, /^\[INV-001\]/);
  assert.equal(reply(t, "no, 18000 minimum").thread.state, "DECLINED");
});
test("accept after counter locks max_fee", () => { const t = th(); reply(t, "20k"); assert.equal(reply(t, "ok deal").thread.agreed_fee, 14000); });
test("scope escalates to manager, no creator mail", () => {
  const s = reply(th(), "Fine at 10k but I want 3 months exclusivity");
  assert.equal(s.thread.state, "ESCALATED"); assert.equal(s.drafts.length, 1);
  assert.equal(s.drafts[0].subject, "ESCALATION [INV-001]"); assert.equal(s.drafts[0].to, "m@x.com");
});
test("unclear: ask once then decline", () => {
  const t = th();
  assert.equal(reply(t, "hmm maybe").drafts.length, 1); assert.ok(t.clarification_used); assert.equal(t.state, "AWAITING_REPLY");
  assert.equal(reply(t, "dunno").thread.state, "DECLINED");
});
test("silence: one reminder then NO_RESPONSE, then locked", () => {
  const t = th();
  assert.equal(onSilence(t).drafts.length, 1); assert.equal(onSilence(t).thread.state, "NO_RESPONSE");
  assert.equal(onSilence(t).drafts.length, 0); assert.equal(reply(t, "yes").thread.state, "NO_RESPONSE");
});
test("opt-out blocks further contact", () => {
  const t = th(); const s = reply(t, "stop emailing me");
  assert.equal(s.thread.state, "DECLINED"); assert.ok(t.do_not_contact); assert.equal(s.drafts.length, 0);
});
test("summary format", () => {
  const a = th(), b = newThread(creator, { ...inv, invite_id: "INV-002" }), c = newThread(creator, { ...inv, invite_id: "INV-003" });
  reply(a, "yes"); reply(b, "not interested"); onSilence(c); onSilence(c);
  assert.equal(summary([c, b, a]).body, "INV-001 | CONFIRMED | 10000\nINV-002 | DECLINED | -\nINV-003 | NO_RESPONSE | -");
});

const wb = (cr: unknown[][], iv: unknown[][]) => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(cr), "Creators"); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(iv), "Invitations"); return XLSX.write(w, { type: "buffer", bookType: "xlsx" }) as Buffer; };
const CH = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"], IH = ["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"];
test("gatekeeper", () => {
  assert.ok(parseWorkbook(fs.readFileSync("public/Glowleaf_Input_Template.xlsx")).ok);
  const bad = (c: unknown[], i: unknown[]) => parseWorkbook(wb([CH, c], [IH, i]));
  const okC = ["C1", "A", "a@b.com", "n", 10, 12], okI = ["I1", "C1", "c", "d", "x", "m@b.com"];
  assert.ok(bad(okC, okI).ok);
  assert.ok(!bad(okC, ["I1", "C9", "c", "d", "x", "m@b.com"]).ok);
  assert.ok(!bad(["C1", "A", "", "n", 10, 12], okI).ok);
  assert.ok(!bad(okC, ["I1", "C1", "c", "d", "x", ""]).ok);
  assert.ok(!bad(["C1", "A", "a@b.com", "n", 15, 12], okI).ok);
  assert.ok(!bad(["C1", "A", "a@b.com", "n", "abc", 12], okI).ok);
  assert.ok(!parseWorkbook(wb([CH.slice(1)], [IH])).ok);
});

import { stripQuoted, htmlToText } from "../lib/quote";
import { buildRaw } from "../lib/mime";
import * as T from "../lib/templates";

test("quoted text stripped", () => {
  assert.equal(stripQuoted("12k works\n\nOn Mon, 30 Nov 2026 at 10:00, Glowleaf <g@x.com> wrote:\n> Fee offered: ₹10,000\n> reply yes"), "12k works");
  assert.equal(stripQuoted("Yes!\n\nOn Mon, Nov 30, 2026 at 10:00 AM Glowleaf\n<g@x.com> wrote:\n> ₹10,000"), "Yes!");
  assert.equal(stripQuoted("Sure\n> old 99999\n-- \nRiya\n9876543210"), "Sure");
  assert.equal(stripQuoted("Okay\n-----Original Message-----\nFrom: x\nFee 50000"), "Okay");
  assert.equal(stripQuoted("Okay\n\nFrom: Glowleaf\nSent: Monday\nTo: me\nFee 50000"), "Okay");
  assert.equal(stripQuoted("On second thought, 12k is fine"), "On second thought, 12k is fine");
  assert.equal(htmlToText('<div>Deal</div><div class="gmail_quote"><blockquote>₹10,000</blockquote></div>').trim(), "Deal");
  assert.equal(fastClassify(stripQuoted("Yes\n> we offered ₹10,000 or maybe 15k")).proposed_fee, null);
});

test("mime threading + encoding", () => {
  const raw = Buffer.from(buildRaw({ from: "a@x.com", to: "b@x.com", subject: "[INV-001] Glowleaf — Launch", body: "Hi ₹1", inReplyTo: "<m2@x>", references: ["<m1@x>", "<m2@x>"] }), "base64url").toString();
  assert.match(raw, /In-Reply-To: <m2@x>\r\n/); assert.match(raw, /References: <m1@x> <m2@x>\r\n/);
  assert.match(raw, /Subject: =\?UTF-8\?B\?/); assert.doesNotMatch(raw, /₹/);
  const body = raw.split("\r\n\r\n")[1]; assert.equal(Buffer.from(body.replace(/\r\n/g, ""), "base64").toString(), "Hi ₹1");
});

test("every creator mail shares one [INV] subject", () => {
  const t = th(); t.agreed_fee = 1;
  const subs = [T.outreach, T.confirmation, T.counter, T.refusal, T.clarify, T.closeout, T.reminder].map((f) => f(t).subject);
  assert.equal(new Set(subs).size, 1); assert.match(subs[0], /^\[INV-001\] /);
});

import { matchThread } from "../lib/inboxScanner";
import { rosterOf } from "../lib/stateMachine";
import { appOrigin } from "../lib/google";

test("roster allowlist + matching stays within the sender's threads", () => {
  const a = newThread(creator, inv);
  const b = newThread({ ...creator, creator_id: "C2", email: "Other@X.com" }, { ...inv, invite_id: "INV-002", creator_id: "C2" });
  const roster = rosterOf([a, b]);
  assert.ok(roster.has("r@x.com") && roster.has("other@x.com")); assert.ok(!roster.has("news@letter.com"));
  assert.equal(matchThread([a, b], "r@x.com", "Re: [INV-002] hi", "")?.invite_id, "INV-001"); // tag belongs to someone else: never cross over
  assert.equal(matchThread([a, b], "other@x.com", "Re: [INV-002] hi", "")?.invite_id, "INV-002");
  b.threadId = "T9"; assert.equal(matchThread([a, b], "other@x.com", "no tag", "T9")?.invite_id, "INV-002");
});

test("dynamic redirect origin", () => {
  const req = (h: Record<string, string>) => new Request("http://localhost:3000/x", { headers: h });
  assert.equal(appOrigin(req({})), "http://localhost:3000");
  assert.equal(appOrigin(req({ "x-forwarded-proto": "https", "x-forwarded-host": "p.vercel.app" })), "https://p.vercel.app");
  process.env.NEXT_PUBLIC_APP_URL = "https://custom.app/"; assert.equal(appOrigin(req({})), "https://custom.app"); delete process.env.NEXT_PUBLIC_APP_URL;
});

test("demo script drives every rule to the expected final states", () => {
  const p = parseWorkbook(demoWorkbook()); assert.ok(p.ok); assert.equal(p.invites.length, 8);
  const ts = p.invites.map((i) => newThread(p.creators.find((c) => c.creator_id === i.creator_id)!, i));
  for (const st of DEMO_STEPS) {
    const t = ts.find((x) => x.invite_id === st.inv)!;
    if (st.kind === "silence") onSilence(t); else onReply(t, fastClassify(st.text!), st.text!);
  }
  const got = Object.fromEntries(ts.map((t) => [t.invite_id, `${t.state}${t.agreed_fee ? ":" + t.agreed_fee : ""}`]));
  assert.deepEqual(got, { "INV-001": "CONFIRMED:10000", "INV-002": "CONFIRMED:10500", "INV-003": "ESCALATED", "INV-004": "DECLINED", "INV-005": "DECLINED", "INV-006": "NO_RESPONSE", "INV-007": "DECLINED", "INV-008": "CONFIRMED:8000" });
  assert.ok(ts.every((t) => t.why), "every decision explains itself");
  assert.ok(ts.find((t) => t.invite_id === "INV-007")!.do_not_contact);
});

test("emails: html + text parts, summary stays plain", () => {
  for (const e of sampleEmails()) {
    assert.ok(e.body.length > 20, e.key);
    if (e.key === "summary") assert.equal(e.html, undefined); else { assert.match(e.html!, /<table/); assert.doesNotMatch(e.html!, /\*\*/); assert.doesNotMatch(e.body, /\*\*/); }
  }
  const o = sampleEmails()[0]; assert.match(o.body, /₹10,000/); assert.match(o.html!, /1 Reel/); assert.match(o.html!, /15 Dec 2026/);
  const raw = Buffer.from(buildRaw({ from: "a@x.com", to: "b@x.com", subject: o.subject, body: o.body, html: o.html }), "base64url").toString();
  assert.match(raw, /multipart\/alternative/); assert.match(raw, /text\/plain/); assert.match(raw, /text\/html/);
});

import { summaries } from "../lib/templates";
import { gateOn, sign, verify } from "../lib/session";
import { MAX_ROWS } from "../lib/validator";

test("one summary per manager, each with only their invitations", () => {
  const a = newThread(creator, inv), b = newThread(creator, { ...inv, invite_id: "INV-002", manager_email: "Other@X.com" }), c = newThread(creator, { ...inv, invite_id: "INV-003", manager_email: "other@x.com" });
  a.state = "CONFIRMED"; a.agreed_fee = 1; b.state = "DECLINED"; c.state = "NO_RESPONSE";
  const s = summaries([a, b, c]);
  assert.equal(s.length, 2);
  assert.equal(s[0].to, "m@x.com"); assert.equal(s[0].body, "INV-001 | CONFIRMED | 1");
  assert.equal(s[1].body, "INV-002 | DECLINED | -\nINV-003 | NO_RESPONSE | -");
});

test("session cookies: signed, expiring, allowlisted", async () => {
  process.env.ALLOWED_EMAILS = "Me@X.com, you@x.com"; process.env.SESSION_SECRET = "s3cret";
  assert.ok(gateOn());
  const t = await sign("me@x.com");
  assert.equal(await verify(t), "me@x.com");
  assert.equal(await verify(t.slice(0, -2) + "xx"), null);                    // tampered
  assert.equal(await verify(await sign("me@x.com", -1)), null);               // expired
  assert.equal(await verify(await sign("eve@x.com")), null);                  // not on the allowlist
  process.env.SESSION_SECRET = "other"; assert.equal(await verify(t), null);   // wrong secret
  delete process.env.ALLOWED_EMAILS; assert.ok(!gateOn());
});

test("row cap exists", () => assert.equal(MAX_ROWS, 2000));

test("brief: own-words replies, other offers, audience size, vague 'ok'", () => {
  assert.equal(fastClassify("Rate for this is INR 18000, I have other offers at 25k").proposed_fee, 18000);
  assert.equal(fastClassify("Brand X offered me 15k but I'd do yours for 12k").proposed_fee, 12000);
  assert.equal(fastClassify("I have 50k followers and need 13,000").proposed_fee, 13000);
  assert.equal(fastClassify("I have 500k followers so I'm worth more").proposed_fee, null);
  assert.equal(fastClassify("Ok let me check my calendar").intent, "unclear");
  assert.equal(fastClassify("Ok").intent, "accept");
});

test("brief: validation only blocks on creators actually invited", () => {
  const w = (cr: unknown[][], iv: unknown[][]) => parseWorkbook(wb([CH, ...cr], [IH, ...iv]));
  const okI = ["I1", "C1", "c", "d", "x", "m@b.com"];
  assert.ok(w([["C1", "A", "a@b.com", "n", 10, 12], ["C9", "Z", "", "n", "oops", 1]], [okI]).ok, "an unused roster row with bad data must not block the campaign");
  assert.ok(!w([["C1", "A", "", "n", 10, 12]], [okI]).ok, "invited creator with no email blocks");
});

import { checkSilence, startBatch } from "../lib/engine";
import { db, resetDb } from "../lib/store";
import { findThread, latestBatch } from "../lib/campaigns";
import { processCreatorReply, handleSilence } from "../lib/engine";
test("brief: silence timer sends one reminder, then NO_RESPONSE, inside 2 hours (45 + 45 min)", async () => {
  resetDb();
  await startBatch(demoWorkbook());
  assert.equal(db().silence, "45min");
  const t0 = Date.now();
  assert.equal(await checkSilence(t0 + 44 * 60_000), 0, "nothing before 45 minutes");
  assert.equal(await checkSilence(t0 + 46 * 60_000), 8, "everyone gets the one reminder at 45 minutes");
  assert.ok(latestBatch()!.threads.every((t) => t.reminder_used && t.state === "AWAITING_REPLY"));
  const sentAt = Date.parse(latestBatch()!.threads[0].lastOutAt!);
  assert.equal(await checkSilence(sentAt + 44 * 60_000), 0);
  assert.equal(await checkSilence(sentAt + 46 * 60_000), 8, "second silence closes them");
  assert.ok(latestBatch()!.threads.every((t) => t.state === "NO_RESPONSE"));
  assert.ok(latestBatch()!.summarySent);
  const s = db().emails.find((e) => e.subject === "Creator outreach summary")!;
  assert.match(s.body, /^INV-001 \| NO_RESPONSE \| -$/m);
  assert.equal(db().emails.filter((e) => e.subject === "Creator outreach summary").length, 1);
  resetDb();
});

test("only creator-conversation mails share the thread subject", () => {
  const t = th();
  assert.equal(T.counter(t).subject, T.threadSubject(t));
  assert.notEqual(T.escalation(t, "x", "y").subject, T.threadSubject(t));
});

test("a professor's workbook: sheet names and headers in any case or spacing still work", () => {
  const w = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([["Creator ID", "Name", "Email", "Niche", "Standard Fee", "Max Fee", "Notes"], ["C1", " Asha ", " asha@x.com ", "Beauty", "₹10,000", "14,000", "extra col"], [], []]), "creators");
  XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([["Invite-ID", "Creator_ID", "Campaign", "Deliverables", "Post Deadline", "Manager Email"], ["INV-1", "C1", "Launch", "1 Reel", new Date(Date.UTC(2026, 11, 15)), "boss@x.com"]]), "INVITATIONS");
  const p = parseWorkbook(XLSX.write(w, { type: "buffer", bookType: "xlsx" }) as Buffer);
  assert.ok(p.ok, JSON.stringify(p.errors));
  assert.equal(p.creators[0].standard_fee, 10000); assert.equal(p.creators[0].max_fee, 14000); assert.equal(p.creators[0].email, "asha@x.com");
  assert.equal(p.invites[0].post_deadline, "2026-12-15");
});

import { spoken } from "../app/narrate";
test("narration reads money and ids naturally", () => {
  assert.equal(spoken("I'd need ₹12k for INV-004."), "I'd need 12 thousand rupees for invitation 4.");
  assert.equal(spoken("Yes, ₹10,500 works.. Done."), "Yes, 10,500 rupees works. Done.");
  assert.equal(spoken("Marked NO_RESPONSE at 12.5k"), "Marked no response at 12.5 thousand");
});

test("demo batches are flagged so the dashboard can say so; real uploads are not", async () => {
  resetDb();
  assert.equal((await startBatch(demoWorkbook(), true)).demo, true);
  assert.equal((await startBatch(demoWorkbook())).demo, undefined);
  resetDb();
});

import { extractEmailList, nameFrom, workbookFromEmails } from "../lib/fromEmails";
test("a plain list of random emails can be turned into a valid campaign", () => {
  const one = (rows: unknown[][]) => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(rows), "Sheet1"); return XLSX.write(w, { type: "buffer", bookType: "xlsx" }) as Buffer; };
  assert.deepEqual(extractEmailList(one([["abc@gmail.com"], ["not an email"], ["XYZ123@Yahoo.com"], ["abc@gmail.com"]])), ["abc@gmail.com", "xyz123@yahoo.com"], "headerless column, filtered, lowercased, de-duplicated");
  assert.deepEqual(extractEmailList(one([["name", "Email Address"], ["A", "a@x.com"], ["B", "bad"]])), ["a@x.com"], "finds the email column by header");
  assert.deepEqual(extractEmailList(Buffer.from("not a workbook at all")).length, 0);
  assert.equal(nameFrom("riya.kapoor42@x.com", 0), "Riya Kapoor"); assert.equal(nameFrom("123@x.com", 4), "Creator 5");
  const good = { emails: ["a@x.com", "b@x.com"], campaign: "C", deliverables: "1 Reel", post_deadline: "2026-12-20", standard_fee: 10000, max_fee: 14000, manager_email: "m@x.com" };
  const p = parseWorkbook(workbookFromEmails(good));
  assert.ok(p.ok, JSON.stringify(p.errors)); assert.equal(p.invites.length, 2); assert.equal(p.invites[1].invite_id, "INV-002");
  assert.ok(!parseWorkbook(workbookFromEmails({ ...good, manager_email: "" })).ok, "still needs a manager email");
  assert.ok(!parseWorkbook(workbookFromEmails({ ...good, standard_fee: 20000 })).ok, "still enforces standard <= max");
});


test("several campaigns run side by side and never mix, even when they reuse INV-001", async () => {
  resetDb();
  const mine = (email: string, mgr: string) => { const w = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([CH, ["C1", "Asha", email, "Beauty", 10000, 14000]]), "Creators"); XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet([IH, ["INV-001", "C1", "Launch", "1 Reel", "2026-12-20", mgr]]), "Invitations"); return XLSX.write(w, { type: "buffer", bookType: "xlsx" }) as Buffer; };
  const A = await startBatch(mine("a@x.com", "mgrA@x.com"));
  const B = await startBatch(mine("b@x.com", "mgrB@x.com"));   // second upload while the first is unfinished
  assert.equal(db().batches.length, 2, "the second upload did not replace the first");
  assert.ok(A.threads[0].batch_id === A.id && B.threads[0].batch_id === B.id);
  // reply by exact campaign
  await processCreatorReply("INV-001", "Yes, happy to do it", {}, A.id);
  assert.equal(A.threads[0].state, "CONFIRMED"); assert.equal(B.threads[0].state, "AWAITING_REPLY");
  // no campaign given: the newest unfinished one with that ID (B), because A is finished
  await processCreatorReply("INV-001", "Not interested");
  assert.equal(B.threads[0].state, "DECLINED");
  // each campaign has its own summary, to its own manager, and its own emails
  const sums = db().emails.filter((e) => e.subject === "Creator outreach summary");
  assert.equal(sums.length, 2);
  assert.deepEqual(sums.map((e) => [e.batch_id, e.to, e.body]).sort(), [[A.id, "mgrA@x.com", "INV-001 | CONFIRMED | 10000"], [B.id, "mgrB@x.com", "INV-001 | DECLINED | -"]].sort());
  assert.equal(db().emails.filter((e) => e.batch_id === A.id && e.direction === "out").length, 3); // outreach, confirmation, summary
  assert.equal(findThread("inv-001", A.id)?.batch.id, A.id);
  resetDb();
});

test("silence timers cover every running campaign; demo campaigns are skipped", async () => {
  resetDb();
  const A = await startBatch(demoWorkbook()), D = await startBatch(demoWorkbook(), true);
  assert.equal(await checkSilence(Date.now() + 46 * 60_000), 8, "only the real campaign gets reminders");
  assert.ok(A.threads.every((t) => t.reminder_used)); assert.ok(D.threads.every((t) => !t.reminder_used));
  await handleSilence(undefined, D.id);                       // manual "simulate silence" targets the chosen campaign only
  assert.ok(D.threads.every((t) => t.reminder_used));
  resetDb();
});

test("old single-campaign saved data is migrated, not lost", async () => {
  resetDb();
  const b = await startBatch(demoWorkbook());
  const old = JSON.parse(JSON.stringify(db())); old.batch = old.batches[0]; delete old.batches; for (const t of old.batch.threads) delete t.batch_id; for (const e of old.emails) delete e.batch_id;
  const fs = await import("node:fs"); const path = await import("node:path");
  fs.writeFileSync(path.join(process.cwd(), "data", "db.json"), JSON.stringify(old));
  (globalThis as unknown as { __db?: unknown }).__db = undefined;      // force a reload from the file
  assert.equal(db().batches.length, 1); assert.equal(db().batches[0].id, b.id);
  assert.ok(db().batches[0].threads.every((t) => t.batch_id === b.id)); assert.ok(db().emails.every((e) => e.batch_id === b.id));
  assert.equal((db() as unknown as { batch?: unknown }).batch, undefined);
  resetDb();
});

test("Gemini fallback: only for unclear replies, parses the JSON, counts tokens, falls back safely", async () => {
  const realFetch = globalThis.fetch, saved = { a: process.env.ANTHROPIC_API_KEY, g: process.env.GEMINI_API_KEY };
  delete process.env.ANTHROPIC_API_KEY; process.env.GEMINI_API_KEY = "test-key";
  let calls = 0, sentKey = "";
  try {
    globalThis.fetch = (async (_u: unknown, init?: RequestInit) => { calls++; sentKey = String((init?.headers as Record<string, string>)["x-goog-api-key"]); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"intent":"counter","fee":9500,"scope":null}' }] } }], usageMetadata: { promptTokenCount: 40, candidatesTokenCount: 9 } })); }) as typeof fetch;
    const fastHit = await classify("Yes, I accept!", 8000);
    assert.equal(calls, 0); assert.equal(fastHit.tokens, 0); // regex handled it: no AI call
    const r = await classify("hmm let me think about what works for the budget", 8000);
    assert.equal(calls, 1); assert.equal(sentKey, "test-key");
    assert.equal(r.result.intent, "counter"); assert.equal(r.result.proposed_fee, 9500); assert.equal(r.tokens, 49);
    globalThis.fetch = (async () => new Response("nope", { status: 500 })) as typeof fetch;
    const bad = await classify("hmm let me think about what works for the budget", 8000);
    assert.equal(bad.result.intent, "unclear"); assert.equal(bad.tokens, 0); // AI failure never breaks the flow
  } finally {
    globalThis.fetch = realFetch;
    if (saved.a === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved.a;
    if (saved.g === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = saved.g;
  }
});
