"use client";

import { Banknote, ReceiptText, Smartphone, Undo2 } from "lucide-react";
import { monthFee } from "@/lib/fees";
import { dueDate, formatDate, MONTHS, money } from "@/lib/format";
import { METHOD_LABEL, type Payment, type Settings, type Student } from "@/lib/types";

/**
 * The 12 months of a year for one student: paid, partly paid (with pending), unpaid, overdue, upcoming.
 * Staff get click-to-pay and undo; students get a challan button on months they still owe.
 */
export function FeeMonths({
  student,
  payments,
  year,
  settings,
  today,
  now,
  onPick,
  onUndo,
  onChallan,
  challanLive,
}: {
  student: Pick<Student, "monthly_fee" | "created_at">;
  payments: Payment[];
  year: number;
  settings: Settings;
  today: string;
  now: { year: number; month: number };
  onPick?: (month: number, payment: Payment | null) => void;
  onUndo?: (payment: Payment) => void;
  onChallan?: (month: number) => void;
  /** For students: months whose challan is not live yet show "Challan from 1 …" instead of the button. */
  challanLive?: (month: number) => boolean;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
      {MONTHS.map((name, i) => {
        const m = i + 1;
        const p = payments.find((x) => x.year === year && x.month === m) ?? null;
        const f = monthFee(student, p, year, m);
        // A future month whose challan the office has released early is due now, not "upcoming".
        const future = year * 12 + m > now.year * 12 + now.month && !(challanLive && challanLive(m));
        const overdue = f.status === "unpaid" && !future && today > dueDate(year, m, settings.dueDay);
        const state =
          f.status === "paid" ? "Paid" : f.status === "partial" ? "Partly paid" : f.status === "not-joined" ? "Before joining" : overdue ? "Overdue" : future ? "Upcoming" : year * 12 + m > now.year * 12 + now.month ? "Due" : "Unpaid";
        const tone =
          f.status === "paid"
            ? "border-emerald-200 bg-emerald-50/70"
            : f.status === "partial"
              ? "border-orange-200 bg-orange-50/50"
              : overdue
                ? "border-red-200 bg-red-50/40"
                : future || f.status === "not-joined"
                  ? "border-dashed border-emerald-900/15 bg-white"
                  : "border-amber-200 bg-amber-50/40";
        const stateTone =
          f.status === "paid"
            ? "text-emerald-700"
            : f.status === "partial"
              ? "text-orange-700"
              : overdue
                ? "text-red-600"
                : future || f.status === "not-joined"
                  ? "text-emerald-900/35"
                  : "text-amber-700";
        const owes = f.status === "unpaid" || f.status === "partial";
        const body = (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-emerald-950">{name}</span>
              <span className={`text-[10px] font-bold tracking-wide uppercase ${stateTone}`}>{state}</span>
            </div>
            <div className="mt-1 min-h-8 text-xs text-emerald-900/60">
              {p ? (
                <>
                  <div className="flex items-center gap-1 font-semibold text-emerald-950 tabular-nums">
                    {money(p.amount)} {p.method === "cash" ? <Banknote className="h-3 w-3" /> : <Smartphone className="h-3 w-3" />}
                    {METHOD_LABEL[p.method]}
                  </div>
                  <div>
                    on {formatDate(p.paid_on)}
                    {f.pending > 0 && <span className="font-semibold text-orange-700"> · {money(f.pending)} pending</span>}
                  </div>
                </>
              ) : f.status === "not-joined" ? null : (
                <div>
                  {money(f.due)} · due {formatDate(dueDate(year, m, settings.dueDay)).slice(0, 6)}
                </div>
              )}
            </div>
          </>
        );
        return (
          <div key={name} className={`relative rounded-xl border transition ${onPick ? "hover:shadow-sm" : ""} ${tone}`}>
            {onPick ? (
              <button type="button" className="w-full p-3 pb-7 text-left" onClick={() => onPick(m, p)}>
                {body}
              </button>
            ) : (
              <div className="p-3 pb-7">{body}</div>
            )}
            <div className="absolute right-2 bottom-1.5 flex gap-0.5">
              {p && onUndo && (
                <button className="rounded-md p-1 text-red-500 hover:bg-red-50" title="Mark unpaid" onClick={() => onUndo(p)}>
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
              )}
              {owes && onChallan && (!challanLive || challanLive(m)) && (
                <button className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100" title="Fee challan" onClick={() => onChallan(m)}>
                  <ReceiptText className="h-3.5 w-3.5" /> Challan
                </button>
              )}
              {owes && onChallan && challanLive && !challanLive(m) && (
                <span className="px-1.5 py-1 text-[11px] text-emerald-900/45">Challan from 1 {name.slice(0, 3)}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
