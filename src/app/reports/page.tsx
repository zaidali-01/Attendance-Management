"use client";

import { ArrowLeft, CalendarCheck, ImageDown, Printer } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { StudentPicker } from "@/components/student-picker";
import { useToast } from "@/components/toast";
import { ReportFooter, ReportHeader } from "@/components/report-sheet";
import { Alert, EmptyState, Loading, PageHeader, Spinner } from "@/components/ui";
import { FitToWidth } from "@/components/voucher";
import { punctualityPct, sumRows, weeklyRows } from "@/lib/attendance";
import { api, errorMessage } from "@/lib/client";
import { formatDate, monthEndOf, monthStartOf, todayYmd } from "@/lib/format";
import { classShort, type DayMark, type Student, type StudentDetail } from "@/lib/types";

/** Width of the report sheet (A4 at 96 dpi). */
const SHEET = 794;

export default function ReportsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <ReportView />
    </Suspense>
  );
}

function presets(today: string) {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const prev = m === 1 ? { y: y - 1, m: 12 } : { y, m: m - 1 };
  return [
    { label: "This month", from: monthStartOf(y, m), to: monthEndOf(y, m) },
    { label: "Last month", from: monthStartOf(prev.y, prev.m), to: monthEndOf(prev.y, prev.m) },
    { label: "Last 3 months", from: monthStartOf(m <= 2 ? y - 1 : y, ((m + 9) % 12) + 1), to: monthEndOf(y, m) },
    { label: "This year", from: `${y}-01-01`, to: `${y}-12-31` },
  ];
}

function ReportView() {
  const toast = useToast();
  const params = useSearchParams();
  const [today] = useState(todayYmd);
  const [students, setStudents] = useState<Student[] | null>(null);
  const [studentId, setStudentId] = useState<number | null>(Number(params.get("student")) || null);
  const [range, setRange] = useState(() => presets(today)[0]);
  const [detail, setDetail] = useState<StudentDetail | null>(null);
  const [marks, setMarks] = useState<{ key: string; rows: DayMark[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);
  const key = `${studentId}|${range.from}|${range.to}`;

  useEffect(() => {
    api<Student[]>("/api/students").then(setStudents, (e) => setError(errorMessage(e)));
  }, []);
  useEffect(() => {
    if (!studentId) return;
    api<StudentDetail>(`/api/students/${studentId}`).then(setDetail, (e) => setError(errorMessage(e)));
  }, [studentId]);
  useEffect(() => {
    if (!studentId || !range.from || !range.to || range.from > range.to) return;
    api<DayMark[]>(`/api/daily-attendance?studentId=${studentId}&start=${range.from}&end=${range.to}`).then(
      (rows) => setMarks({ key: `${studentId}|${range.from}|${range.to}`, rows }),
      (e) => setError(errorMessage(e)),
    );
  }, [studentId, range]);

  const current = detail?.id === studentId ? detail : null;
  const rows = current && marks?.key === key ? weeklyRows(marks.rows, range.from, range.to, current.attendance) : null;
  const total = rows ? sumRows(rows) : null;

  async function downloadImage() {
    if (!reportRef.current || !current) return;
    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      // The sheet has a fixed A4 width, so the image is the same on a phone and a computer.
      const url = await toPng(reportRef.current, { pixelRatio: 2, backgroundColor: "#ffffff", width: SHEET, style: { transform: "none", margin: "0" } });
      const a = document.createElement("a");
      a.href = url;
      a.download = `Attendance_${current.name.replace(/[^\w]+/g, "-")}_${range.from}_${range.to}.png`;
      a.click();
    } catch (e) {
      toast("error", `Could not create the image: ${errorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  }

  const th = "border border-emerald-900/15 px-3 py-2";
  const td = "border border-emerald-900/10 px-3 py-2 text-right tabular-nums";
  const pct = (v: number | null) => (v == null ? "—" : `${v}%`);

  return (
    <div>
      <Link href="/attendance" className="no-print mb-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 hover:underline">
        <ArrowLeft className="h-4 w-4" /> Attendance
      </Link>
      <PageHeader title="Attendance report" description="Week-by-week attendance for one student, ready to print or share." />
      {error && (
        <div className="mb-4">
          <Alert kind="error">{error}</Alert>
        </div>
      )}
      <div className="no-print card mb-6 space-y-4 p-5">
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <span className="label">Student</span>
            {students ? <StudentPicker students={students} value={studentId} onChange={setStudentId} /> : <div className="input text-emerald-900/40">Loading…</div>}
          </div>
          <div>
            <label className="label" htmlFor="r-from">From</label>
            <input id="r-from" type="date" className="input" value={range.from} onChange={(e) => setRange({ label: "", from: e.target.value, to: range.to })} />
          </div>
          <div>
            <label className="label" htmlFor="r-to">To</label>
            <input id="r-to" type="date" className="input" value={range.to} min={range.from} onChange={(e) => setRange({ label: "", from: range.from, to: e.target.value })} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {presets(today).map((p) => (
              <button
                key={p.label}
                className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ring-inset ${
                  range.label === p.label ? "bg-emerald-700 text-white ring-emerald-700" : "text-emerald-800 ring-emerald-900/15 hover:bg-emerald-50"
                }`}
                onClick={() => setRange(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={!rows} onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print
            </button>
            <button className="btn-secondary" disabled={!rows || exporting} onClick={downloadImage}>
              {exporting ? <Spinner className="h-4 w-4" /> : <ImageDown className="h-4 w-4" />} Image
            </button>
          </div>
        </div>
      </div>

      {!studentId ? (
        <div className="card">
          <EmptyState icon={<CalendarCheck className="h-10 w-10" />} title="Choose a student">
            The report appears here, ready to print or save as an image.
          </EmptyState>
        </div>
      ) : !current || !rows || !total ? (
        !error && <Loading />
      ) : (
        <div className="card overflow-hidden bg-slate-100 p-3 sm:p-5 print:border-0 print:bg-white print:p-0">
          <FitToWidth width={SHEET}>
            <div ref={reportRef} className="weekly-sheet flex flex-col bg-white text-emerald-950 shadow-sm print:!min-h-[275mm] print:!w-full print:shadow-none" style={{ width: SHEET, minHeight: 1040 }}>
              <ReportHeader />
              <div className="flex-1 px-9 pt-6 pb-6">
                <div className="flex items-end justify-between gap-3 border-b-2 pb-2" style={{ borderColor: "#8DB255" }}>
                  <h2 className="text-[20px] font-bold">Attendance Report</h2>
                  <span className="text-[13px] font-semibold text-emerald-900/70">
                    {formatDate(range.from)} – {formatDate(range.to)}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2">
                  {[
                    ["Student", current.name],
                    ["Class", classShort(current.class_name)],
                    ["Roll #", current.roll_no ?? "—"],
                    ["Generated", formatDate(today)],
                  ].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-emerald-900/15 px-3 py-1.5">
                      <div className="text-[10px] font-semibold tracking-wide text-emerald-900/50 uppercase">{k}</div>
                      <div className="text-[14px] leading-snug font-bold break-words">{v}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-5 gap-2 text-center">
                  {(
                    [
                      ["Attendance", pct(total.pct), "text-emerald-800"],
                      ["Punctuality", pct(punctualityPct(total)), "text-sky-700"],
                      ["Present", total.present, "text-emerald-700"],
                      ["Late", total.late, "text-amber-600"],
                      ["Absent", total.absent, "text-red-600"],
                    ] as const
                  ).map(([label, value, tone]) => (
                    <div key={label} className="rounded-xl bg-emerald-50/80 px-2 py-2.5">
                      <div className={`text-[22px] leading-tight font-bold tabular-nums ${tone}`}>{value}</div>
                      <div className="text-[11px] font-semibold tracking-wide text-emerald-900/55 uppercase">{label}</div>
                    </div>
                  ))}
                </div>

                <table className="mt-5 w-full border-collapse text-[13px]">
                  <thead className="text-[11px] font-semibold tracking-wide text-emerald-900/70 uppercase" style={{ background: "#eef5e4" }}>
                    <tr>
                      <th className={`${th} text-left`}>Week</th>
                      <th className={`${th} text-right`}>Days</th>
                      <th className={`${th} text-right`}>Present</th>
                      <th className={`${th} text-right`}>Late</th>
                      <th className={`${th} text-right`}>Absent</th>
                      <th className={`${th} text-right`}>Holiday</th>
                      <th className={`${th} text-right`}>Attendance</th>
                      <th className={`${th} text-right`}>Punctuality</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={8} className="px-3 py-6 text-center text-emerald-900/50">
                          No attendance marked in this period.
                        </td>
                      </tr>
                    )}
                    {rows.map((r) => (
                      <tr key={`${r.start}-${r.legacyId ?? ""}`}>
                        <td className="border border-emerald-900/10 px-3 py-2 whitespace-nowrap">
                          {formatDate(r.start).slice(0, 6)} – {formatDate(r.end).slice(0, 6)}
                          {r.legacy && <span className="ml-1 text-xs text-emerald-900/45">(weekly total)</span>}
                        </td>
                        <td className={td}>{r.tally.working}</td>
                        <td className={td}>{r.tally.present}</td>
                        <td className={td}>{r.tally.late}</td>
                        <td className={td}>{r.tally.absent}</td>
                        <td className={td}>{r.tally.holiday}</td>
                        <td className={`${td} font-semibold`}>{pct(r.tally.pct)}</td>
                        <td className={`${td} font-semibold`}>{r.legacy ? "—" : pct(punctualityPct(r.tally))}</td>
                      </tr>
                    ))}
                  </tbody>
                  {rows.length > 0 && (
                    <tfoot className="font-semibold" style={{ background: "#eef5e4" }}>
                      <tr>
                        <td className="border border-emerald-900/10 px-3 py-2">Overall</td>
                        <td className={td}>{total.working}</td>
                        <td className={td}>{total.present}</td>
                        <td className={td}>{total.late}</td>
                        <td className={td}>{total.absent}</td>
                        <td className={td}>{total.holiday}</td>
                        <td className={td}>{pct(total.pct)}</td>
                        <td className={td}>{pct(punctualityPct(total))}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
                <p className="mt-3 text-[11.5px] text-emerald-900/55">
                  Days = days classes were held (holidays not counted). Attendance = (present + late) ÷ days. Punctuality = present (on time) ÷ (present
                  + late).
                </p>
              </div>
              <ReportFooter />
            </div>
          </FitToWidth>
        </div>
      )}
    </div>
  );
}
