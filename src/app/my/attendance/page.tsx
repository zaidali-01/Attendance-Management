"use client";

import { useEffect, useState } from "react";
import { MonthCalendar, StatusBadge, StatusLegend } from "@/components/attendance-ui";
import { Alert, Loading, PageHeader } from "@/components/ui";
import { useUser } from "@/components/user-context";
import { sumRows, weeklyRows } from "@/lib/attendance";
import { api, errorMessage } from "@/lib/client";
import { currentMonth, formatDate, formatDay, monthEndOf, monthStartOf, MONTHS, todayYmd } from "@/lib/format";
import type { DayMark } from "@/lib/types";

/** A student's own attendance calendar with weekly totals. */
export default function MyAttendancePage() {
  const { user } = useUser();
  const [today] = useState(todayYmd);
  const [ym, setYm] = useState(currentMonth);
  const [day, setDay] = useState(today);
  const [data, setData] = useState<{ key: string; marks: DayMark[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const id = user?.studentId;
  const key = `${ym.year}-${ym.month}`;
  const start = monthStartOf(ym.year, ym.month);
  const end = monthEndOf(ym.year, ym.month);

  useEffect(() => {
    if (!id) return;
    api<DayMark[]>(`/api/daily-attendance?studentId=${id}&start=${start}&end=${end}`).then(
      (marks) => setData({ key: `${ym.year}-${ym.month}`, marks }),
      (e) => setError(errorMessage(e)),
    );
  }, [id, start, end, ym]);

  const marks = data?.key === key ? data.marks : null;
  const byDay = new Map((marks ?? []).map((m) => [m.day, m.status]));
  const weeks = marks ? weeklyRows(marks, start, end) : [];
  const total = sumRows(weeks);

  return (
    <div>
      <PageHeader title="My Attendance" description="Every day you were marked present, late, absent or on holiday." />
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card self-start p-4 sm:p-5">
          <MonthCalendar
            year={ym.year}
            month={ym.month}
            selected={day}
            today={today}
            onSelect={setDay}
            onMonthChange={(y, m) => {
              setYm({ year: y, month: m });
              setDay(monthStartOf(y, m));
            }}
            status={(d) => byDay.get(d)}
          />
          <div className="mt-4 flex items-center justify-between rounded-xl border border-emerald-900/10 bg-emerald-50/40 px-3 py-2.5 text-sm">
            <span className="font-semibold text-emerald-950">{formatDay(day)}</span>
            {byDay.get(day) ? <StatusBadge status={byDay.get(day)!} /> : <span className="text-xs text-emerald-900/50">Not marked</span>}
          </div>
          <div className="mt-3">
            <StatusLegend />
          </div>
        </section>

        <section className="card self-start overflow-hidden">
          <div className="border-b border-emerald-900/10 px-5 py-4">
            <h2 className="font-semibold text-emerald-950">
              {MONTHS[ym.month - 1]} {ym.year}
            </h2>
            {marks && (
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {(
                  [
                    ["Attendance", total.pct == null ? "—" : `${total.pct}%`, "text-emerald-800"],
                    ["Present", total.present, "text-emerald-700"],
                    ["Late", total.late, "text-amber-600"],
                    ["Absent", total.absent, "text-red-600"],
                  ] as const
                ).map(([k, v, tone]) => (
                  <div key={k} className="rounded-xl bg-emerald-50/70 px-2 py-2">
                    <div className={`text-xl font-bold tabular-nums ${tone}`}>{v}</div>
                    <div className="text-[11px] text-emerald-900/55">{k}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {!marks ? (
            !error && <Loading />
          ) : weeks.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-emerald-900/55">No attendance marked this month yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-emerald-50/70 text-xs font-semibold tracking-wide text-emerald-900/60 uppercase">
                <tr>
                  <th className="px-4 py-2.5 text-left">Week</th>
                  <th className="px-2 py-2.5 text-center">P</th>
                  <th className="px-2 py-2.5 text-center">L</th>
                  <th className="px-2 py-2.5 text-center">A</th>
                  <th className="px-4 py-2.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/5">
                {weeks.map((w) => (
                  <tr key={w.start}>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {formatDate(w.start).slice(0, 6)} – {formatDate(w.end).slice(0, 6)}
                    </td>
                    <td className="px-2 py-2.5 text-center text-emerald-700 tabular-nums">{w.tally.present}</td>
                    <td className="px-2 py-2.5 text-center text-amber-700 tabular-nums">{w.tally.late}</td>
                    <td className="px-2 py-2.5 text-center text-red-600 tabular-nums">{w.tally.absent}</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{w.tally.pct == null ? "—" : `${w.tally.pct}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
}
