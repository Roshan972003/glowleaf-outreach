"use client";
import Link from "next/link";
import { ArrowRight, Leaf } from "lucide-react";
import { ThemeToggle, useTheme } from "./ui";

export function LandingNav() {
  const theme = useTheme();
  return (
    <header className="sticky top-0 z-30 border-b border-ink/[0.08] bg-surface/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-2.5 md:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="Glowleaf Outreach home">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-gradient-to-br from-[#2D6A4F] to-[#1B4332] text-white shadow-sm"><Leaf className="h-4 w-4" /></span>
          <span className="text-[15px] font-semibold tracking-tight">Glowleaf <span className="font-normal text-ink/60">Outreach</span></span>
        </Link>
        <nav className="ml-6 hidden items-center gap-5 text-sm text-ink/70 md:flex" aria-label="Sections">
          <a className="hover:text-ink" href="#how">How it works</a>
          <a className="hover:text-ink" href="#rules">The rules</a>
          <a className="hover:text-ink" href="#features">Features</a>
        </nav>
        <span className="mx-auto" />
        <ThemeToggle mode={theme.mode} next={theme.next} />
        <Link href="/dashboard" className="btn-primary">Open dashboard <ArrowRight className="h-4 w-4" /></Link>
      </div>
    </header>
  );
}
