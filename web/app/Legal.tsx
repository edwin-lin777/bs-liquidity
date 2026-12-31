// The shared look of the privacy and terms pages: one narrow column of plain text.
import Link from "next/link";
import type { ReactNode } from "react";

export const CONTACT_EMAIL = "bsliquidity@gmail.com";
export const LAST_UPDATED = "31 December 2026";

export function Legal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-2xl px-6 py-14 text-[15px] leading-7">
      <Link href="/" className="text-sm font-semibold">
        BS Liquidity
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-[#5d646d]">Last updated {LAST_UPDATED}</p>
      <div className="mt-10 space-y-9">{children}</div>
      <nav className="mt-14 flex gap-5 border-t border-[#e3e5e9] pt-6 text-sm text-[#5d646d]">
        <Link href="/board" className="underline underline-offset-4">
          The board
        </Link>
        <Link href="/privacy" className="underline underline-offset-4">
          Privacy
        </Link>
        <Link href="/terms" className="underline underline-offset-4">
          Terms
        </Link>
      </nav>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <div className="mt-2 space-y-3 [&_a]:underline [&_a]:underline-offset-4 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}

export function Contact() {
  return <a href={"mailto:" + CONTACT_EMAIL}>{CONTACT_EMAIL}</a>;
}
