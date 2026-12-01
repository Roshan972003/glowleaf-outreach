import Link from "next/link";
import { Leaf } from "lucide-react";

export function Legal({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold"><span className="grid h-7 w-7 place-items-center rounded-lg bg-brandbg text-white"><Leaf className="h-4 w-4" /></span>Glowleaf Outreach</Link>
      <h1 className="mt-8 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-ink/60">Last updated 1 December 2026</p>
      <div className="mt-6 space-y-4 text-[15px] leading-relaxed text-ink/80 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
    </main>
  );
}
