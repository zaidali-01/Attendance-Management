"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ReportViewer } from "@/components/report-viewer";
import { Alert, Loading, MonthPicker } from "@/components/ui";
import type { MonthlyReport } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { currentMonth, monthKey, parseMonthKey } from "@/lib/format";

export default function ReportPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ReportView />
    </Suspense>
  );
}

/** Monthly report for ?student= or a whole ?class=, for ?month=YYYY-MM (&tests=0 hides test marks). */
function ReportView() {
  const params = useSearchParams();
  const studentId = Number(params.get("student")) || null;
  const cls = params.get("class");
  const [{ year, month }, setMonth] = useState(() => parseMonthKey(params.get("month")) ?? currentMonth());
  const [data, setData] = useState<{ key: string; reports: MonthlyReport[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${studentId}|${cls}|${year}-${month}`;

  useEffect(() => {
    const q = studentId ? `studentId=${studentId}` : `class=${cls}`;
    api<MonthlyReport | MonthlyReport[]>(`/api/reports/monthly?${q}&year=${year}&month=${month}`).then(
      (r) => setData({ key: `${studentId}|${cls}|${year}-${month}`, reports: Array.isArray(r) ? r : [r] }),
      (e) => setError(errorMessage(e)),
    );
  }, [studentId, cls, year, month]);

  if (!studentId && !cls) return <Alert kind="error">Choose a student or a class from Academics → Reports.</Alert>;
  const reports = data?.key === key ? data.reports : null;

  return (
    <div>
      <Link
        href={`/academics?tab=reports${cls ? `&class=${cls}` : ""}&month=${monthKey(year, month)}`}
        className="no-print mb-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Academics
      </Link>
      {error && <Alert kind="error">{error}</Alert>}
      {!reports ? (
        !error && <Loading />
      ) : (
        <ReportViewer
          key={key}
          reports={reports}
          defaultTests={params.get("tests") !== "0"}
          extra={<MonthPicker year={year} month={month} onChange={(y, m) => setMonth({ year: y, month: m })} />}
        />
      )}
    </div>
  );
}
