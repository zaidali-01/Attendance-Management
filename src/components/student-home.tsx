"use client";

import { ArrowRight, CalendarCheck, KeyRound, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { RATING_LABEL, shownRating, testPct, type MonthlyReport } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { monthFee, owes } from "@/lib/fees";
import { currentMonth, dueDate, formatDate, monthKey, MONTHS, money } from "@/lib/format";
import { classLabel, isChallanLive, type Settings, type StudentDetail } from "@/lib/types";
import { Face } from "./rating-ui";
import { AverageFace } from "./report-sheet";
import { Alert, Loading } from "./ui";

/** Home page for student logins: this month at a glance. */
export function StudentHome({ studentId }: { studentId: number | null }) {
  const [now] = useState(currentMonth);
  const [student, setStudent] = useState<StudentDetail | null>(null);
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!studentId) return;
    Promise.all([
      api<StudentDetail>(`/api/students/${studentId}`),
      api<MonthlyReport>(`/api/reports/monthly?studentId=${studentId}&year=${now.year}&month=${now.month}`),
      api<Settings>("/api/settings"),
    ]).then(
      ([s, r, st]) => {
        setStudent(s);
        setReport(r);
        setSettings(st);
      },
      (e) => setError(errorMessage(e)),
    );
  }, [studentId, now]);

  if (!studentId) return <Alert kind="warning">This login is not linked to a student. Please contact the academy.</Alert>;
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!student || !report || !settings) return <Loading />;

  const payment = student.payments.find((p) => p.year === now.year && p.month === now.month) ?? null;
  const fee = monthFee(student, payment, now.year, now.month);
  // Next month's challan, once the office releases it early (or from its 1st, when it becomes this month).
  const next = now.month === 12 ? { year: now.year + 1, month: 1 } : { year: now.year, month: now.month + 1 };
  const nextPayment = student.payments.find((p) => p.year === next.year && p.month === next.month) ?? null;
  const nextFee = monthFee(student, nextPayment, next.year, next.month);
  const nextOut = isChallanLive(settings, next.year, next.month, now) && owes(nextFee);
  const nextName = MONTHS[next.month - 1];
  // The card shows next month when this month is settled and next month's challan is out.
  const showNext = nextOut && !owes(fee);
  const a = report.attendance;
  const rated = report.subjects.filter((s) => s.rating).length;
  const tests = report.subjects.flatMap((s) => s.tests.map((t) => ({ ...t, subject: s.subject }))).sort((x, y) => y.test_date.localeCompare(x.test_date));
  const first = student.name.trim().split(/\s+/)[0];

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-green-600 px-6 py-8 text-white shadow-lg sm:px-10">
        <div className="absolute -top-16 -right-16 h-56 w-56 rounded-full bg-white/10" />
        <div className="absolute right-24 -bottom-20 h-40 w-40 rounded-full bg-white/5" />
        <div className="relative flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-2xl font-bold">{first.charAt(0).toUpperCase()}</div>
          <div className="min-w-0">
            <p className="text-sm text-emerald-100/80">Assalam-o-Alaikum,</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{student.name}</h1>
            <p className="text-sm text-emerald-50/85">
              {classLabel(student.class_name)}
              {student.roll_no ? ` · Roll # ${student.roll_no}` : ""}
            </p>
          </div>
        </div>
        {student.subjects.length > 0 && (
          <div className="relative mt-5 flex flex-wrap gap-1.5">
            {student.subjects.map((s) => (
              <span key={s} className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
                {s}
              </span>
            ))}
          </div>
        )}
      </section>

      <h2 className="text-lg font-semibold text-emerald-950">
        {MONTHS[now.month - 1]} {now.year} so far
      </h2>

      <div className="grid gap-4 md:grid-cols-3">
        <Link href="/my/attendance" className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-emerald-900/70">
              <CalendarCheck className="h-4 w-4 text-emerald-600" /> Attendance
            </span>
            <ArrowRight className="h-4 w-4 text-emerald-900/30 transition group-hover:translate-x-0.5 group-hover:text-emerald-700" />
          </div>
          <div className="mt-3 text-4xl font-bold text-emerald-950 tabular-nums">{a.pct == null ? "—" : `${a.pct}%`}</div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-emerald-900/10">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${a.pct ?? 0}%` }} />
          </div>
          <div className="mt-3 flex gap-3 text-xs text-emerald-900/65">
            <span>
              <b className="text-emerald-700">{a.present}</b> present
            </span>
            <span>
              <b className="text-amber-600">{a.late}</b> late
            </span>
            <span>
              <b className="text-red-600">{a.absent}</b> absent
            </span>
          </div>
        </Link>

        <Link href="/my/progress" className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-emerald-900/70">
              <TrendingUp className="h-4 w-4 text-emerald-600" /> Progress
            </span>
            <ArrowRight className="h-4 w-4 text-emerald-900/30 transition group-hover:translate-x-0.5 group-hover:text-emerald-700" />
          </div>
          {rated > 0 || report.behavior.rating ? (
            <div className="mt-3 flex items-center gap-4">
              <AverageFace report={report} size={48} />
              <div className="text-sm text-emerald-900/70">
                <div>
                  <b className="text-emerald-950">{rated}</b> of {report.subjects.length} subjects rated
                </div>
                {report.behavior.rating && (
                  <div className="mt-1 flex items-center gap-1.5">
                    Behaviour <Face rating={report.behavior.rating} size={18} /> {RATING_LABEL[report.behavior.rating]}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-emerald-900/60">Your teachers haven&apos;t added this month&apos;s progress yet. You can see last month on My Progress.</p>
          )}
          {shownRating(report.punctuality) && (
            <div className="mt-auto pt-3 text-xs text-emerald-900/60">
              Punctuality: <b>{RATING_LABEL[shownRating(report.punctuality)!]}</b>
              {shownRating(report.regularity) && (
                <>
                  {" "}
                  · Regularity: <b>{RATING_LABEL[shownRating(report.regularity)!]}</b>
                </>
              )}
            </div>
          )}
        </Link>

        <Link
          href={showNext ? `/my/fees?challan=${monthKey(next.year, next.month)}` : fee.status === "unpaid" || fee.status === "partial" ? `/my/fees?challan=${monthKey(now.year, now.month)}` : "/my/fees"}
          className="card group flex flex-col p-5 transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-emerald-900/70">
              <Wallet className="h-4 w-4 text-emerald-600" /> {showNext ? nextName : MONTHS[now.month - 1]} fee
            </span>
            <ArrowRight className="h-4 w-4 text-emerald-900/30 transition group-hover:translate-x-0.5 group-hover:text-emerald-700" />
          </div>
          {showNext ? (
            <>
              <div className="mt-3 text-2xl font-bold text-amber-700">{money(nextFee.pending)} due</div>
              <div className="mt-1 text-sm text-emerald-900/60">
                By {formatDate(dueDate(next.year, next.month, settings.dueDay))}
                {fee.status === "paid" && ` · ${MONTHS[now.month - 1]} paid ✓`}
              </div>
              <div className="mt-auto flex items-center gap-1.5 pt-3 text-sm font-semibold text-emerald-700">
                <ReceiptText className="h-4 w-4" /> Get your {nextName} challan
              </div>
            </>
          ) : fee.status === "paid" ? (
            <>
              <div className="mt-3 text-2xl font-bold text-emerald-700">Paid ✓</div>
              <div className="mt-1 text-sm text-emerald-900/60">
                {money(fee.paid)} on {payment && formatDate(payment.paid_on)}
              </div>
            </>
          ) : fee.status === "partial" || fee.status === "unpaid" ? (
            <>
              {fee.status === "partial" ? (
                <>
                  <div className="mt-3 text-2xl font-bold text-orange-700">{money(fee.pending)} pending</div>
                  <div className="mt-1 text-sm text-emerald-900/60">{money(fee.paid)} received so far</div>
                </>
              ) : (
                <div className="mt-3 text-2xl font-bold text-amber-700">{money(fee.due)} due</div>
              )}
              <div className="mt-auto flex items-center gap-1.5 pt-3 text-sm font-semibold text-emerald-700">
                <ReceiptText className="h-4 w-4" /> Get your fee challan
              </div>
              {nextOut && <div className="mt-1 text-xs text-emerald-900/55">{nextName} challan is also out — see My Fees.</div>}
            </>
          ) : (
            <div className="mt-3 text-sm text-emerald-900/60">Nothing due this month.</div>
          )}
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-emerald-900/10 px-5 py-4">
            <h3 className="font-semibold text-emerald-950">This month&apos;s tests</h3>
            <Link href="/my/progress?view=tests" className="text-sm font-semibold text-emerald-700 hover:underline">
              All test scores
            </Link>
          </div>
          {tests.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-emerald-900/55">No tests yet this month.</p>
          ) : (
            <ul className="divide-y divide-emerald-900/5">
              {tests.map((t) => {
                const pct = testPct(t);
                return (
                  <li key={t.id} className="px-5 py-3">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium text-emerald-950">{t.title}</div>
                        <div className="text-xs text-emerald-900/55">
                          {t.subject} · {formatDate(t.test_date)}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-semibold tabular-nums">
                        {t.absent ? <span className="text-red-600">Absent</span> : t.marks == null ? <span className="text-emerald-900/40">Not marked</span> : `${t.marks} / ${t.total_marks}`}
                      </div>
                    </div>
                    {pct != null && (
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-emerald-900/10">
                        <div className={`h-full ${pct >= 75 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-400" : "bg-red-500"}`} style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <h3 className="font-semibold text-emerald-950">Your account</h3>
          <p className="mt-1 text-sm text-emerald-900/60">Signed in as {student.login?.username ?? "student"}.</p>
          <Link href="/account" className="btn-secondary mt-4 w-full">
            <KeyRound className="h-4 w-4" /> Change password
          </Link>
          <p className="mt-3 text-xs text-emerald-900/50">Forgot your password? Ask the academy office to reset it.</p>
        </section>
      </div>
    </div>
  );
}
