"use client";

import { CheckCircle2, CircleDashed, FileText, Printer, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { shownRating, type MonthlyReport } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { monthKey, MONTHS } from "@/lib/format";
import { classLabel, type ClassName } from "@/lib/types";
import { Face } from "../rating-ui";
import { AverageFace } from "../report-sheet";
import { Alert, EmptyState, Loading, Toggle } from "../ui";

/** Every student's report for the month, with what is still missing. */
export function ReportsTab({ cls, year, month, onEdit }: { cls: ClassName; year: number; month: number; onEdit: (studentId: number) => void }) {
  const [reports, setReports] = useState<MonthlyReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [includeTests, setIncludeTests] = useState(true);

  useEffect(() => {
    api<MonthlyReport[]>(`/api/reports/monthly?class=${cls}&year=${year}&month=${month}`).then(setReports, (e) => setError(errorMessage(e)));
  }, [cls, year, month]);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!reports) return <Loading />;
  if (reports.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={<Users className="h-10 w-10" />} title={`No students in ${classLabel(cls)}`} />
      </div>
    );
  }

  const q = `month=${monthKey(year, month)}&tests=${includeTests ? 1 : 0}`;
  const ready = reports.filter((r) => r.subjects.length > 0 && r.subjects.every((s) => s.rating) && r.behavior.rating).length;

  return (
    <div>
      <div className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="font-semibold text-emerald-950">
            {classLabel(cls)} · {MONTHS[month - 1]} {year}
          </div>
          <div className="text-sm text-emerald-900/60">
            {ready} of {reports.length} reports complete
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Toggle checked={includeTests} onChange={setIncludeTests} label="Include test marks" />
          <Link href={`/academics/report?class=${cls}&${q}`} className="btn-primary">
            <Printer className="h-4 w-4" /> Print all {reports.length}
          </Link>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-emerald-50/70 text-left text-xs font-semibold tracking-wide text-emerald-900/60 uppercase">
              <tr>
                <th className="w-12 px-4 py-3 whitespace-nowrap">Sr #</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Subjects rated</th>
                <th className="px-4 py-3">Tests</th>
                <th className="px-4 py-3">Attendance</th>
                <th className="px-4 py-3">Behaviour</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/5">
              {reports.map((r, i) => {
                const rated = r.subjects.filter((s) => s.rating).length;
                const tests = r.subjects.reduce((a, s) => a + s.tests.length, 0);
                const marked = r.subjects.reduce((a, s) => a + s.tests.filter((t) => t.marks != null || t.absent).length, 0);
                const complete = r.subjects.length > 0 && rated === r.subjects.length && !!r.behavior.rating;
                return (
                  <tr key={r.student.id} className="hover:bg-emerald-50/40">
                    <td className="px-4 py-3 text-xs text-emerald-900/45 tabular-nums">{i + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {complete ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <CircleDashed className="h-4 w-4 text-emerald-900/25" />}
                        <span className="font-medium text-emerald-950">{r.student.name}</span>
                      </div>
                      {r.student.roll_no && <div className="pl-6 text-xs text-emerald-900/50">Roll {r.student.roll_no}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <AverageFace report={r} size={22} />
                        <span className={rated === r.subjects.length && rated > 0 ? "text-emerald-700" : "text-amber-700"}>
                          {rated} / {r.subjects.length}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-emerald-900/70">{tests ? `${marked}/${tests} with marks` : "—"}</td>
                    <td className="px-4 py-3 text-emerald-900/70">
                      <div className="flex items-center gap-1.5">
                        {shownRating(r.regularity) && <Face rating={shownRating(r.regularity)!} size={18} />}
                        {r.attendance.pct == null ? "Not marked" : `${r.attendance.pct}%`}
                      </div>
                    </td>
                    <td className="px-4 py-3">{r.behavior.rating ? <Face rating={r.behavior.rating} size={22} /> : <span className="text-xs text-amber-700">Not set</span>}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
<button className="btn-ghost px-2 py-1.5 text-xs" onClick={() => onEdit(r.student.id)}>
                          Edit
                        </button>
                        <Link href={`/academics/report?student=${r.student.id}&${q}`} className="btn-secondary px-3 py-1.5 text-xs">
                          <FileText className="h-3.5 w-3.5" /> Report
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
