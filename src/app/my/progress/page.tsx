"use client";

import { BookOpen, CalendarCheck, ClipboardCheck, FileText, Smile, TrendingUp } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Collapsible } from "@/components/collapsible";
import { Face, RatingScale } from "@/components/rating-ui";
import { ReportViewer } from "@/components/report-viewer";
import { Alert, Loading, MonthPicker, PageHeader, Segmented } from "@/components/ui";
import { useUser } from "@/components/user-context";
import { RATING_COLOR, RATING_LABEL, shownRating, testPct, type MonthlyReport, type Rating } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { currentMonth, formatDate, MONTHS } from "@/lib/format";

/** A student's own monthly progress: Academics, Punctuality, Behaviour — or the printable report. */
export default function MyProgressPage() {
  return (
    <Suspense fallback={<Loading />}>
      <MyProgress />
    </Suspense>
  );
}

type View = "progress" | "tests" | "report";

function MyProgress() {
  const { user } = useUser();
  const params = useSearchParams();
  const [{ year, month }, setMonth] = useState(currentMonth);
  const [view, setView] = useState<View>(() => {
    const v = params.get("view");
    return v === "tests" || v === "report" ? v : "progress";
  });
  const [data, setData] = useState<{ key: string; report: MonthlyReport } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = `${year}-${month}`;
  const id = user?.studentId;

  useEffect(() => {
    if (!id) return;
    api<MonthlyReport>(`/api/reports/monthly?studentId=${id}&year=${year}&month=${month}`).then(
      (report) => setData({ key: `${year}-${month}`, report }),
      (e) => setError(errorMessage(e)),
    );
  }, [id, year, month]);

  const r = data?.key === key ? data.report : null;

  return (
    <div>
      <PageHeader
        title="My Progress"
        description={`How you did in ${MONTHS[month - 1]} ${year}: academics, test scores, punctuality and behaviour.`}
        actions={<MonthPicker year={year} month={month} onChange={(y, m) => setMonth({ year: y, month: m })} />}
      />
      <div className="no-print mb-5">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            {
              value: "progress",
              label: (
                <span className="flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4" /> My progress
                </span>
              ),
            },
            {
              value: "tests",
              label: (
                <span className="flex items-center gap-1.5">
                  <ClipboardCheck className="h-4 w-4" /> Test scores
                </span>
              ),
            },
            {
              value: "report",
              label: (
                <span className="flex items-center gap-1.5">
                  <FileText className="h-4 w-4" /> Report card
                </span>
              ),
            },
          ]}
        />
      </div>
      {error && <Alert kind="error">{error}</Alert>}
      {!r ? (
        !error && <Loading />
      ) : view === "report" ? (
        <ReportViewer key={key} reports={[r]} />
      ) : view === "tests" ? (
        <TestScores r={r} />
      ) : (
        <ProgressView r={r} />
      )}
    </div>
  );
}

function RatingCard({ label, value, hint }: { label: string; value: Rating | null; hint?: string }) {
  return (
    <div
      className="flex items-center gap-3 rounded-2xl border border-emerald-900/10 p-4"
      style={value ? { background: `${RATING_COLOR[value]}14` } : undefined}
    >
      {value ? <Face rating={value} size={44} /> : <div className="h-11 w-11 rounded-full border-2 border-dashed border-emerald-900/15" />}
      <div>
        <div className="text-xs font-semibold tracking-wide text-emerald-900/55 uppercase">{label}</div>
        <div className="text-lg font-bold text-emerald-950">{value ? RATING_LABEL[value] : "Not rated yet"}</div>
        {hint && <div className="text-xs text-emerald-900/55">{hint}</div>}
      </div>
    </div>
  );
}

function ProgressView({ r }: { r: MonthlyReport }) {
  const a = r.attendance;
  return (
    <div className="space-y-5">
      <Collapsible
        icon={<BookOpen className="h-5 w-5" />}
        title="1 · Academics"
        summary={r.subjects.length ? `${r.subjects.filter((s) => s.rating).length} of ${r.subjects.length} subjects rated` : "No subjects yet"}
      >
        <div className="p-5">
          {r.subjects.length === 0 ? (
            <p className="text-sm text-emerald-900/60">No subjects yet. The academy will add them.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {r.subjects.map((s) => (
                <div key={s.subject} className="rounded-2xl border border-emerald-900/10 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold text-emerald-950">{s.subject}</h3>
                    {s.rating ? (
                      <span
                        className="flex items-center gap-1.5 text-sm font-semibold"
                        style={{ color: s.rating >= 4 ? "#2f8a3c" : s.rating === 3 ? "#9a7b00" : "#c2410c" }}
                      >
                        <Face rating={s.rating} size={30} /> {RATING_LABEL[s.rating]}
                      </span>
                    ) : (
                      <span className="text-xs text-emerald-900/40">Not rated yet</span>
                    )}
                  </div>
                  {s.comment && <p className="mt-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-sm text-emerald-900/80 italic">“{s.comment}”</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </Collapsible>

      <Collapsible
        icon={<CalendarCheck className="h-5 w-5" />}
        title="2 · Punctuality & Regularity"
        summary={
          a.working
            ? `Whole of ${MONTHS[r.month - 1]}: ${a.pct}% attendance · Punctuality ${shownRating(r.punctuality) ? RATING_LABEL[shownRating(r.punctuality)!] : "—"} · Regularity ${shownRating(r.regularity) ? RATING_LABEL[shownRating(r.regularity)!] : "—"}`
            : `No attendance marked in ${MONTHS[r.month - 1]} yet`
        }
      >
        <div className="p-5">
          <p className="mb-3 text-xs text-emerald-900/55">
            For the whole month: {formatDate(r.start)} – {formatDate(r.end)}.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {(
              [
                ["Days", a.working, "text-emerald-950"],
                ["Present", a.present, "text-emerald-700"],
                ["Late", a.late, "text-amber-600"],
                ["Absent", a.absent, "text-red-600"],
                ["Attendance", a.pct == null ? "—" : `${a.pct}%`, "text-emerald-800"],
              ] as const
            ).map(([k, v, tone]) => (
              <div key={k} className="rounded-xl bg-emerald-50/70 px-3 py-2 text-center">
                <div className={`text-2xl font-bold tabular-nums ${tone}`}>{v}</div>
                <div className="text-xs text-emerald-900/55">{k}</div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <RatingCard
              label="Punctuality"
              value={shownRating(r.punctuality)}
              hint={r.punctuality.onTimePct != null ? `On time on ${r.punctuality.onTimePct}% of days attended` : undefined}
            />
            <RatingCard label="Regularity" value={shownRating(r.regularity)} hint={a.pct != null ? `${a.pct}% attendance` : undefined} />
          </div>
        </div>
      </Collapsible>

      <Collapsible
        icon={<Smile className="h-5 w-5" />}
        title="3 · Behaviour"
        summary={r.behavior.rating ? `${RATING_LABEL[r.behavior.rating]}${r.behavior.comment ? ` — “${r.behavior.comment}”` : ""}` : "Not added yet"}
      >
        <div className="p-5">
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
            <RatingScale value={r.behavior.rating} size={34} />
            <div className="flex-1 text-center sm:text-left">
              <div className="text-xs font-semibold tracking-wide text-emerald-900/55 uppercase">Coordinator&apos;s comment</div>
              <p className="mt-1 text-base text-emerald-950">{r.behavior.comment ?? (r.behavior.rating ? "—" : "Not added yet.")}</p>
            </div>
          </div>
        </div>
      </Collapsible>
    </div>
  );
}

const pctTone = (p: number) =>
  p >= 75
    ? { bar: "bg-emerald-500", text: "text-emerald-700", soft: "bg-emerald-50 text-emerald-700" }
    : p >= 50
      ? { bar: "bg-amber-400", text: "text-amber-700", soft: "bg-amber-50 text-amber-800" }
      : { bar: "bg-red-500", text: "text-red-600", soft: "bg-red-50 text-red-700" };

/** Every test of the month, subject by subject, with marks, percentage and the subject average. */
function TestScores({ r }: { r: MonthlyReport }) {
  const all = r.subjects.flatMap((s) => s.tests);
  const scored = all.map(testPct).filter((p): p is number => p != null);
  const overall = scored.length ? Math.round((scored.reduce((a, p) => a + p, 0) / scored.length) * 10) / 10 : null;
  const absent = all.filter((t) => t.absent).length;
  const subjects = r.subjects
    .map((s) => {
      const ps = s.tests.map(testPct).filter((p): p is number => p != null);
      return { ...s, avg: ps.length ? Math.round((ps.reduce((a, p) => a + p, 0) / ps.length) * 10) / 10 : null };
    })
    .sort((a, b) => b.tests.length - a.tests.length);
  const best = subjects.filter((s) => s.avg != null).sort((a, b) => b.avg! - a.avg!)[0];

  if (all.length === 0) {
    return (
      <div className="card flex flex-col items-center px-6 py-14 text-center">
        <ClipboardCheck className="h-10 w-10 text-emerald-300" />
        <h2 className="mt-3 font-semibold text-emerald-950">No tests in {MONTHS[r.month - 1]}</h2>
        <p className="mt-1 text-sm text-emerald-900/60">Your test scores appear here as soon as your teachers enter them. Try another month above.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["Tests", all.length, "text-emerald-950"],
            ["Average", overall == null ? "—" : `${overall}%`, overall == null ? "text-emerald-950" : pctTone(overall).text],
            ["Best subject", best ? best.subject : "—", "text-emerald-800"],
            ["Absent", absent, absent ? "text-red-600" : "text-emerald-950"],
          ] as const
        ).map(([k, v, tone]) => (
          <div key={k} className="card px-3 py-3 sm:px-4">
            <div className="text-[11px] font-semibold tracking-wide text-emerald-900/55 uppercase">{k}</div>
            <div className={`mt-0.5 truncate text-2xl font-bold tabular-nums ${tone}`}>{v}</div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-emerald-50/70 text-left text-xs font-semibold tracking-wide text-emerald-900/60 uppercase">
              <tr>
                <th className="px-3 py-3 sm:px-4">Subject</th>
                <th className="px-3 py-3 sm:px-4">Test</th>
                <th className="px-3 py-3 sm:px-4">Date</th>
                <th className="px-3 py-3 text-right sm:px-4">Marks</th>
                <th className="hidden w-[28%] px-4 py-3 sm:table-cell">Score</th>
                <th className="hidden px-4 py-3 text-right sm:table-cell">Subject avg</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) =>
                s.tests.length === 0 ? (
                  <tr key={s.subject} className="border-t border-emerald-900/10">
                    <td className="px-3 py-3 sm:px-4 align-top">
                      <div className="font-semibold text-emerald-950">{s.subject}</div>
                      {s.teacher && <div className="text-xs text-emerald-900/50">{s.teacher}</div>}
                    </td>
                    <td colSpan={3} className="px-3 py-3 text-emerald-900/45 sm:px-4">
                      No tests this month
                    </td>
                    <td className="hidden sm:table-cell" />
                    <td className="hidden px-4 py-3 text-right text-emerald-900/35 sm:table-cell">—</td>
                  </tr>
                ) : (
                  s.tests.map((t, i) => {
                    const p = testPct(t);
                    return (
                      <tr key={t.id} className={`hover:bg-emerald-50/40 ${i === 0 ? "border-t border-emerald-900/10" : ""}`}>
                        {i === 0 && (
                          <td rowSpan={s.tests.length} className="px-3 py-3 sm:px-4 align-top">
                            <div className="font-semibold text-emerald-950">{s.subject}</div>
                            {s.teacher && <div className="text-xs text-emerald-900/50">{s.teacher}</div>}
                            {s.avg != null && (
                              <span
                                className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums sm:hidden ${pctTone(s.avg).soft}`}
                              >
                                Avg {s.avg}%
                              </span>
                            )}
                          </td>
                        )}
                        <td className="border-l border-emerald-900/5 px-3 py-3 sm:px-4 font-medium text-emerald-950">{t.title}</td>
                        <td className="px-3 py-3 sm:px-4 whitespace-nowrap text-emerald-900/65">
                          <span className="sm:hidden">{formatDate(t.test_date).slice(0, 6)}</span>
                          <span className="hidden sm:inline">{formatDate(t.test_date)}</span>
                        </td>
                        <td className="px-3 py-3 sm:px-4 text-right whitespace-nowrap tabular-nums">
                          {t.absent ? (
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">Absent</span>
                          ) : t.marks == null ? (
                            <span className="text-xs text-emerald-900/40">Not marked</span>
                          ) : (
                            <>
                              <span className="font-bold text-emerald-950">{t.marks}</span>
                              <span className="text-emerald-900/50"> / {t.total_marks}</span>
                              {p != null && <div className={`text-[11px] font-semibold sm:hidden ${pctTone(p).text}`}>{p}%</div>}
                            </>
                          )}
                        </td>
                        <td className="hidden px-4 py-3 sm:table-cell">
                          {p == null ? (
                            <span className="text-emerald-900/30">—</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-emerald-900/10">
                                <div className={`h-full rounded-full ${pctTone(p).bar}`} style={{ width: `${p}%` }} />
                              </div>
                              <span className={`w-12 text-right text-xs font-semibold tabular-nums ${pctTone(p).text}`}>{p}%</span>
                            </div>
                          )}
                        </td>
                        {i === 0 && (
                          <td rowSpan={s.tests.length} className="hidden px-4 py-3 text-right align-top sm:table-cell">
                            {s.avg != null ? (
                              <span className={`rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${pctTone(s.avg).soft}`}>{s.avg}%</span>
                            ) : (
                              <span className="text-xs text-emerald-900/40">{s.tests.every((t) => t.absent) ? "Absent" : "—"}</span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })
                ),
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
