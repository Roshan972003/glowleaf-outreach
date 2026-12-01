import { redirect } from "next/navigation";
import { Leaf, ShieldCheck } from "lucide-react";
import { gateOn } from "../../lib/session";

export const dynamic = "force-dynamic";
const MSG: Record<string, string> = {
  denied: "That Google account isn't allowed to use this app.",
  config: "Sign-in isn't configured yet: set the Google client ID/secret and SESSION_SECRET.",
  failed: "Sign-in failed. Please try again.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!gateOn()) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="card fade-up w-full max-w-sm p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] text-white shadow-lg"><Leaf className="h-6 w-6" /></span>
        <h1 className="mt-4 text-xl font-semibold tracking-tight">Glowleaf Outreach</h1>
        <p className="mt-1 text-sm text-ink/70">Sign in to continue.</p>
        {error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">{MSG[error] ?? MSG.failed}</p>}
        <a href="/api/auth/login" className="btn-primary mt-6 w-full justify-center !py-2.5">Continue with Google</a>
        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-ink/60"><ShieldCheck className="h-3.5 w-3.5" /> Only approved accounts can sign in.</p>
      </div>
    </main>
  );
}
