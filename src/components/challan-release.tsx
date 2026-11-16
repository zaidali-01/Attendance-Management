"use client";

import { Eye, EyeOff, Users } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "@/lib/client";
import { currentMonth, monthKey, MONTHS } from "@/lib/format";
import { isChallanLive, type Settings } from "@/lib/types";
import { useToast } from "./toast";
import { Spinner } from "./ui";

/** Which months' challans students can get: each month goes live on its 1st; next month can be released early. */
export function ChallanRelease({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const toast = useToast();
  const [now] = useState(currentMonth);
  const [busy, setBusy] = useState(false);
  const nextIdx = now.year * 12 + now.month; // (0-based month index of next month) = current 1-based
  const next = { year: Math.floor(nextIdx / 12), month: (nextIdx % 12) + 1 };
  const live = isChallanLive(settings, next.year, next.month, now);
  const nextName = MONTHS[next.month - 1];

  async function set(month: string | null) {
    setBusy(true);
    try {
      onChange(await api<Settings>("/api/challan-release", { method: "PUT", json: { month } }));
      toast("success", month ? `${nextName} challans are now available to students` : `${nextName} challans hidden until 1 ${nextName.slice(0, 3)}`);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card space-y-3 p-5">
      <div className="flex items-center gap-2 font-semibold text-emerald-950">
        <Users className="h-4 w-4 text-emerald-600" /> Student access
      </div>
      <p className="text-sm text-emerald-900/70">
        Students can download challans up to <b>{live ? `${nextName} ${next.year}` : `${MONTHS[now.month - 1]} ${now.year}`}</b>. Each month opens automatically on its 1st.
      </p>
      {live ? (
        <button className="btn-secondary w-full" disabled={busy} onClick={() => set(null)}>
          {busy ? <Spinner className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />} Hide {nextName} until the 1st
        </button>
      ) : (
        <button className="btn-primary w-full" disabled={busy} onClick={() => set(monthKey(next.year, next.month))}>
          {busy ? <Spinner className="h-4 w-4" /> : <Eye className="h-4 w-4" />} Make {nextName} live now
        </button>
      )}
    </div>
  );
}
