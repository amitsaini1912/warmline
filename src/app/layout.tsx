import type { Metadata } from "next";
import Link from "next/link";
import { llmAvailable, modelName } from "@/lib/llm";
import { NavLink } from "@/components/NavLink";
import "./globals.css";

export const metadata: Metadata = {
  title: "Warmline: cold emails that start warm",
  description: "Find Indian startup founders you share something with, and write them an honest, short email.",
};

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/profile", label: "Your background", step: "1" },
  { href: "/people", label: "Find people", step: "2" },
  { href: "/tracker", label: "Outreach", step: "3" },
  { href: "/database", label: "Startup database", step: "" },
];

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const ai = await llmAvailable();
  return (
    <html lang="en">
      <body className="antialiased">
        <div className="flex min-h-screen">
          <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-white px-4 py-6 md:flex">
            <Link href="/" className="mb-8 flex items-center gap-2 px-2">
              <span className="grid h-7 w-7 place-items-center rounded-md bg-accent text-sm font-bold text-white">W</span>
              <span className="font-semibold tracking-tight">Warmline</span>
            </Link>
            <nav className="flex flex-col gap-1">
              {NAV.map((n) => (
                <NavLink key={n.href} href={n.href} step={n.step}>{n.label}</NavLink>
              ))}
            </nav>
            <div className="mt-auto rounded-lg border border-line p-3 text-xs text-muted">
              <div className="flex items-center gap-2 font-medium text-ink">
                <span className={`h-2 w-2 rounded-full ${ai ? "bg-green-500" : "bg-amber-400"}`} />
                {ai ? "Local AI on" : "Template mode"}
              </div>
              <p className="mt-1">
                {ai ? `Using ${modelName()} via Ollama.` : "Ollama not found. Extraction and emails use rules + templates."}
              </p>
            </div>
          </aside>

          <div className="flex-1">
            <header className="flex items-center gap-4 border-b border-line bg-white px-4 py-3 md:hidden">
              <span className="font-semibold">Warmline</span>
              {NAV.map((n) => <Link key={n.href} href={n.href} className="text-sm text-muted">{n.label.split(" ")[0]}</Link>)}
            </header>
            <main className="mx-auto max-w-5xl px-5 py-8 md:px-10">{children}</main>
          </div>
        </div>
      </body>
    </html>
  );
}
