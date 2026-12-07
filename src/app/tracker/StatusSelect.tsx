"use client";

import { useTransition } from "react";
import { setStatusAction } from "../actions";
import { OUTREACH_STATUSES } from "@/lib/types";

export function StatusSelect({ id, value }: { id: number; value: string }) {
  const [busy, start] = useTransition();
  return (
    <select
      className="rounded-md border border-line bg-white px-2 py-1 text-sm"
      defaultValue={value}
      disabled={busy}
      onChange={(e) => start(() => setStatusAction(id, e.target.value))}
    >
      {OUTREACH_STATUSES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
    </select>
  );
}
