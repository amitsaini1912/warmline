"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function NavLink({ href, step, children }: { href: string; step: string; children: React.ReactNode }) {
  const path = usePathname();
  const active = path === href || path.startsWith(href + "/");
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-lg px-2 py-2 text-sm ${active ? "bg-accent-soft font-medium text-ink" : "text-muted hover:bg-stone-50 hover:text-ink"}`}
    >
      <span className={`grid h-5 w-5 place-items-center rounded text-[11px] ${step ? (active ? "bg-accent text-white" : "bg-stone-100") : ""}`}>
        {step || "·"}
      </span>
      {children}
    </Link>
  );
}
