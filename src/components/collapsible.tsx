"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

/**
 * A section that starts minimised and opens with the arrow; the summary line stays visible.
 * `variant="card"` is a full card (pages), `"panel"` a bordered box inside a card.
 * Printing shows it as on screen.
 */
export function Collapsible({
  title,
  icon,
  summary,
  defaultOpen = false,
  variant = "card",
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  summary?: React.ReactNode;
  defaultOpen?: boolean;
  variant?: "card" | "panel";
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const card = variant === "card";
  return (
    <section className={card ? "card overflow-hidden" : "overflow-hidden rounded-xl border border-emerald-900/10"}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`flex w-full items-center gap-3 text-left transition-colors ${card ? "bg-emerald-50/50 px-5 py-4 hover:bg-emerald-50" : "bg-emerald-50/40 px-4 py-3 hover:bg-emerald-50"}`}
      >
        {icon && <span className="text-emerald-700">{icon}</span>}
        <span className="min-w-0 flex-1">
          <span className={`block font-semibold text-emerald-950 ${card ? "text-lg" : "text-sm tracking-wide uppercase"}`}>{title}</span>
          {summary && <span className="mt-0.5 block text-sm text-emerald-900/70">{summary}</span>}
        </span>
        <span className="no-print flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <span className="hidden sm:inline">{open ? "Hide" : "Show"}</span>
          <ChevronDown className={`h-5 w-5 transition-transform ${open ? "rotate-180" : ""}`} />
        </span>
      </button>
      <div className={`border-t border-emerald-900/10 ${open ? "" : "hidden"}`}>{children}</div>
    </section>
  );
}
