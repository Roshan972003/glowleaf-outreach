import { NextResponse } from "next/server";
import { api } from "../../../../../lib/store";
import { disconnect } from "../../../../../lib/google";
export const dynamic = "force-dynamic";
async function handler() { await disconnect(); return NextResponse.json({ ok: true }); }
export const POST = api(handler);
