"use client";

import { BookOpen, CalendarCheck, FileText, Smile } from "lucide-react";
import { useEffect, useState } from "react";
import { Face, RatingScale } from "@/components/rating-ui";
import { ReportViewer } from "@/components/report-viewer";
import { Alert, Loading, MonthPicker, PageHeader, Segmented } from "@/components/ui";
import { useUser } from "@/components/user-context";
import { RATING_COLOR, RATING_LABEL, shownRating, testPct, type MonthlyReport, type Rating } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { currentMonth, formatDate, MONTHS } from "@/lib/format";

/** A student's own monthly progress: Academics, Punctuality, Behaviour — or the printable report. */
export default function MyProgressPage() {
  const { user } = useUser();
  const [{ year, month }, setMonth] = useState(currentMonth);
  const [view, setView] = useState<"progress" | "report">("progress");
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
        description={`How you did in ${MONTHS[month - 1]} ${year}: academics, punctuality and behaviour.`}
        actions={<MonthPicker year={year} month={month} onChange={(y, m) => setMonth({ year: y, month: m })} />}
      />
      <div className="no-print mb-5">
        <Segmented
          value={view}
          onChange={setView}
          options={[
            { value: "progress", label: "My progress" },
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
      ) : (
        <ProgressView r={r} />
      )}
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-2 border-b border-emerald-900/10 bg-emerald-50/50 px-5 py-3.5">
        <span className="text-emerald-600">{icon}</span>
        <h2 className="font-semibold text-emerald-950">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function RatingCard({ label, value, hint }: { label: string; value: Rating | null; hint?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-emerald-900/10 p-4" style={value ? { background: `${RATING_COLOR[value]}14` } : undefined}>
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
      <Section icon={<BookOpen className="h-5 w-5" />} title="1 · Academics">
        {r.subjects.length === 0 ? (
          <p className="text-sm text-emerald-900/60">No subjects yet. The academy will add them.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {r.subjects.map((s) => (
              <div key={s.subject} className="rounded-2xl border border-emerald-900/10 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-emerald-950">{s.subject}</h3>
                  {s.rating ? (
                    <span className="flex items-center gap-1.5 text-sm font-semibold" style={{ color: s.rating >= 4 ? "#2f8a3c" : s.rating === 3 ? "#9a7b00" : "#c2410c" }}>
                      <Face rating={s.rating} size={30} /> {RATING_LABEL[s.rating]}
                    </span>
                  ) : (
                    <span className="text-xs text-emerald-900/40">Not rated yet</span>
                  )}
                </div>
                {s.comment && <p className="mt-2 rounded-xl bg-emerald-50/70 px-3 py-2 text-sm text-emerald-900/80 italic">“{s.comment}”</p>}
                {s.tests.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {s.tests.map((t) => {
                      const pct = testPct(t);
                      return (
                        <li key={t.id}>
                          <div className="flex justify-between gap-2 text-sm">
                            <span className="truncate text-emerald-900/75">
                              {t.title} <span className="text-xs text-emerald-900/45">· {formatDate(t.test_date).slice(0, 6)}</span>
                            </span>
                            <span className="font-semibold tabular-nums">
                              {t.absent ? <span className="text-red-600">Absent</span> : t.marks == null ? <span className="text-emerald-900/40">—</span> : `${t.marks}/${t.total_marks}`}
                            </span>
                          </div>
                          {pct != null && (
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-emerald-900/10">
                              <div className={`h-full ${pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section icon={<CalendarCheck className="h-5 w-5" />} title="2 · Punctuality & Regularity">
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
          <RatingCard label="Punctuality" value={shownRating(r.punctuality)} hint={r.punctuality.onTimePct != null ? `On time on ${r.punctuality.onTimePct}% of days attended` : undefined} />
          <RatingCard label="Regularity" value={shownRating(r.regularity)} hint={a.pct != null ? `${a.pct}% attendance` : undefined} />
        </div>
      </Section>

      <Section icon={<Smile className="h-5 w-5" />} title="3 · Behaviour">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <RatingScale value={r.behavior.rating} size={34} />
          <div className="flex-1 text-center sm:text-left">
            <div className="text-xs font-semibold tracking-wide text-emerald-900/55 uppercase">Coordinator&apos;s comment</div>
            <p className="mt-1 text-base text-emerald-950">{r.behavior.comment ?? (r.behavior.rating ? "—" : "Not added yet.")}</p>
          </div>
        </div>
      </Section>
    </div>
  );
}
