"use client";

import { Phone } from "lucide-react";
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { shownRating, testPct, type MonthlyReport } from "@/lib/academics";
import { formatDate, MONTHS } from "@/lib/format";
import { classShort } from "@/lib/types";
import { Face, RatingBadge, RatingScale } from "./rating-ui";
import { RichText } from "./rich-text";

const GREEN = "#8DB255";

/** The academy banner (same as the printed letterhead). */
export function ReportHeader() {
  return (
    <div className="report-header px-6 py-4 text-center text-black" style={{ background: GREEN, fontFamily: '"Times New Roman", Times, serif' }}>
      <div className="leading-none">
        <span className="text-[34px] font-bold tracking-tight">AL-ISMAT</span> <span className="text-[26px] font-bold">Academy</span>
        <sup className="ml-0.5 text-[13px]">®</sup>
      </div>
      <div className="mt-1.5 flex items-center justify-center gap-3 text-[13px]">
        <span className="h-px w-24 bg-black/70" /> Since 2006 <span className="h-px w-24 bg-black/70" />
      </div>
    </div>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect width="24" height="24" rx="3" fill="#1877F2" />
      <path d="M16.5 24v-9.3h3.1l.5-3.6h-3.6V8.8c0-1 .3-1.8 1.8-1.8h1.9V3.8c-.3 0-1.5-.1-2.8-.1-2.8 0-4.6 1.7-4.6 4.8v2.6H9.6v3.6h3.2V24z" fill="#fff" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <defs>
        <linearGradient id="ig" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#FEDA75" />
          <stop offset=".35" stopColor="#FA7E1E" />
          <stop offset=".6" stopColor="#D62976" />
          <stop offset="1" stopColor="#4F5BD5" />
        </linearGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill="url(#ig)" />
      <rect x="5" y="5" width="14" height="14" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16.4" cy="7.6" r="1" fill="#fff" />
    </svg>
  );
}

/** Contact details and the green bottom band (same as the printed letterhead). */
export function ReportFooter() {
  return (
    <div className="report-footer text-center" style={{ fontFamily: '"Times New Roman", Times, serif' }}>
      <div className="space-y-1 px-6 py-3">
        <div className="flex items-center justify-center gap-2 text-[15px] text-black">
          <Phone className="h-4 w-4 fill-black" /> 0321-4117988 / 0336-4447628
        </div>
        <div className="text-[14px]" style={{ color: "#5a1f1f" }}>
          225-R2, Shadiwal Road, Johar Town, Lahore
        </div>
        <div className="flex items-center justify-center gap-1.5 text-[14px] text-black">
          <FacebookIcon /> <InstagramIcon /> ALISMATACADEMY
        </div>
      </div>
      <div className="h-5" style={{ background: GREEN }} />
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-3.5 mb-1.5 flex items-center gap-2">
      <span className="h-5 w-1.5 rounded-full" style={{ background: GREEN }} />
      <h3 className="text-[15px] font-bold tracking-wide text-emerald-950 uppercase">{children}</h3>
    </div>
  );
}

/**
 * The monthly Student Performance Report (one A4 page): academics with emoji ratings, the month's
 * tests (optional), punctuality & regularity from attendance, behaviour, the coordinator's signature,
 * and the letterhead footer at the bottom of the page.
 */
export const ReportSheet = forwardRef<HTMLDivElement, { report: MonthlyReport; includeTests: boolean; issuedOn: string }>(function ReportSheet(
  { report, includeTests, issuedOn },
  ref,
) {
  const { student, attendance: a } = report;
  const testRows = report.subjects.flatMap((s) => s.tests.map((t, i) => ({ ...t, subject: s.subject, first: i === 0, span: s.tests.length })));
  const showTests = includeTests && testRows.length > 0;
  const cell = "border border-emerald-900/15 px-2.5 py-1.5 align-middle";

  // Printing: text is never shrunk. A long report simply continues on a second page; the sheet is made
  // exactly as many A4 pages tall as it needs (297 mm = 1123 px each) so the letterhead footer sits at
  // the bottom of its last page. The height is measured on a hidden copy laid out as it prints.
  const sheet = useRef<HTMLDivElement | null>(null);
  const [pages, setPages] = useState(1);
  const setRefs = useCallback(
    (el: HTMLDivElement | null) => {
      sheet.current = el;
      if (typeof ref === "function") ref(el);
      else if (ref) ref.current = el;
    },
    [ref],
  );
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const measure = () => {
      // Printing uses a smaller base size for spacing (globals.css: html 11px); measure the same way
      // (restored straight away, before the screen repaints).
      const html = document.documentElement;
      const prev = html.style.fontSize;
      html.style.fontSize = "11px";
      const copy = el.cloneNode(true) as HTMLElement;
      Object.assign(copy.style, { position: "absolute", left: "-20000px", top: "0", width: "794px", maxWidth: "none", minHeight: "0", visibility: "hidden" });
      document.body.appendChild(copy);
      const h = copy.offsetHeight;
      copy.remove();
      html.style.fontSize = prev;
      // Slack for rows that move to the next page instead of splitting, and for the margin repeated at the
      // top and bottom of every page the report continues on (see .report-body in globals.css).
      let p = Math.max(1, Math.ceil((h + 40) / 1123));
      if (p > 1) p = Math.ceil((h + 40 + (p - 1) * 80) / 1123);
      setPages(p);
    };
    measure();
    document.fonts?.ready.then(measure);
  }, [report, includeTests]);
  const head = "text-left text-[11px] font-semibold tracking-wide text-emerald-900/70 uppercase";
  const n = showTests ? 3 : 2;

  return (
    <div
      ref={setRefs}
      style={{ ["--pages" as string]: pages }}
      className="report-sheet mx-auto flex min-h-[1123px] w-full max-w-[794px] flex-col bg-white text-[13px] text-emerald-950 shadow-sm print:shadow-none"
    >
      <ReportHeader />
      <div className="report-body flex-1 px-7 pt-4 pb-2">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-2 border-b-2 pb-2" style={{ borderColor: GREEN }}>
            <h2 className="text-[19px] font-bold">Student Performance Report</h2>
            <span className="text-[14px] font-semibold text-emerald-900/70">
              {MONTHS[report.month - 1]} {report.year}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ["Name", student.name],
              ["Roll #", student.roll_no ?? "—"],
              ["Class", classShort(student.class_name)],
              ["Month", `${MONTHS[report.month - 1]} ${report.year}`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-emerald-900/15 px-3 py-1.5">
                <div className="text-[10px] font-semibold tracking-wide text-emerald-900/50 uppercase">{k}</div>
                <div className="text-[14px] leading-snug font-bold break-words">{v}</div>
              </div>
            ))}
          </div>

          <SectionTitle>1 · Academics</SectionTitle>
          {report.subjects.length === 0 ? (
            <p className="rounded-lg border border-dashed border-emerald-900/20 px-3 py-4 text-center text-emerald-900/50">
              No subjects selected for this student.
            </p>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr className={head} style={{ background: "#eef5e4" }}>
                  <th className={`${cell} w-[22%]`}>Subject</th>
                  <th className={`${cell} w-[34%]`}>Performance</th>
                  <th className={cell}>Teacher&apos;s comments</th>
                </tr>
              </thead>
              <tbody>
                {report.subjects.map((s) => (
                  <tr key={s.subject} className="print-keep">
                    <td className={cell}>
                      <div className="font-semibold">{s.subject}</div>
                      {s.teacher && <div className="text-[10.5px] text-emerald-900/50">{s.teacher}</div>}
                    </td>
                    <td className={cell}>
                      <RatingScale value={s.rating} size={18} labels="selected" />
                    </td>
                    <td className={`${cell} text-[12.5px]`}>{s.comment ? <RichText html={s.comment} /> : <span className="text-emerald-900/35">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {showTests && (
            <>
              <SectionTitle>2 · Tests this month</SectionTitle>
              <table className="w-full border-collapse">
                <thead>
                  <tr className={head} style={{ background: "#eef5e4" }}>
                    <th className={`${cell} w-[22%]`}>Subject</th>
                    <th className={cell}>Test</th>
                    <th className={`${cell} w-[13%]`}>Date</th>
                    <th className={`${cell} w-[13%] text-right`}>Marks</th>
                    <th className={`${cell} w-[22%]`}>Score</th>
                  </tr>
                </thead>
                <tbody>
                  {testRows.map((t) => {
                    const pct = testPct(t);
                    return (
                      <tr key={t.id} className="print-keep">
                        {t.first && (
                          <td className={`${cell} font-semibold`} rowSpan={t.span}>
                            {t.subject}
                          </td>
                        )}
                        <td className={cell}>{t.title}</td>
                        <td className={`${cell} text-[12px] whitespace-nowrap`}>{formatDate(t.test_date).slice(0, 6)}</td>
                        <td className={`${cell} text-right font-semibold tabular-nums whitespace-nowrap`}>
                          {t.absent ? (
                            <span className="text-red-600">Absent</span>
                          ) : t.marks == null ? (
                            <span className="text-emerald-900/35">—</span>
                          ) : (
                            `${t.marks} / ${t.total_marks}`
                          )}
                        </td>
                        <td className={cell}>
                          {pct == null ? (
                            <span className="text-emerald-900/35">—</span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-emerald-900/10">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${pct}%`, background: pct >= 75 ? "#3BB04A" : pct >= 50 ? "#FBCF1F" : "#E5232A" }}
                                />
                              </div>
                              <span className="w-11 text-right text-[12px] font-semibold tabular-nums">{pct}%</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}

          <SectionTitle>{n} · Punctuality &amp; Regularity</SectionTitle>
          <div className="print-keep grid gap-3 rounded-lg border border-emerald-900/15 p-3 sm:grid-cols-[1.5fr_1fr]">
            <div>
              <div className="text-[12px] text-emerald-900/60">
                Whole month: {formatDate(report.start)} – {formatDate(report.end)}
              </div>
              <div className="mt-2 grid grid-cols-5 gap-1.5 text-center">
                {(
                  [
                    ["Days", a.working, "text-emerald-950"],
                    ["Present", a.present, "text-emerald-700"],
                    ["Late", a.late, "text-amber-600"],
                    ["Absent", a.absent, "text-red-600"],
                    ["Attendance", a.pct == null ? "—" : `${a.pct}%`, "text-emerald-800"],
                  ] as const
                ).map(([k, v, tone]) => (
                  <div key={k} className="rounded-md bg-emerald-50/70 px-1 py-1.5">
                    <div className={`text-[16px] font-bold tabular-nums ${tone}`}>{v}</div>
                    <div className="text-[10px] text-emerald-900/55">{k}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-emerald-900/55 uppercase">Punctuality</div>
                <RatingBadge value={shownRating(report.punctuality)} />
                {report.punctuality.onTimePct != null && (
                  <span className="ml-1 text-[11px] text-emerald-900/50">({report.punctuality.onTimePct}% on time)</span>
                )}
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-wide text-emerald-900/55 uppercase">Regularity</div>
                <RatingBadge value={shownRating(report.regularity)} />
                {a.pct != null && <span className="ml-1 text-[11px] text-emerald-900/50">({a.pct}% attendance)</span>}
              </div>
            </div>
          </div>

          <SectionTitle>{n + 1} · Behaviour</SectionTitle>
          <div className="print-keep grid items-center gap-3 rounded-lg border border-emerald-900/15 p-3 sm:grid-cols-[auto_1fr]">
            <RatingScale value={report.behavior.rating} size={22} labels="selected" />
            <div>
              <div className="text-[11px] font-semibold tracking-wide text-emerald-900/55 uppercase">Coordinator&apos;s comments</div>
              <div className="text-[14px] font-medium">
                {report.behavior.comment ? <RichText html={report.behavior.comment} /> : <span className="text-emerald-900/35">—</span>}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Signature space, then the letterhead footer — always at the bottom of the page. */}
      <div className="report-sign print-keep px-7 pt-2 pb-3">
        <div className="flex items-end justify-between gap-6 text-[12px]">
          <div className="text-emerald-900/60">Dated: {formatDate(issuedOn)}</div>
          <div className="w-64 text-center">
            <div className="h-12" />
            <div className="border-t border-black/60 pt-1 font-semibold">Coordinator&apos;s signature</div>
            <div className="text-emerald-900/60">AL-ISMAT Academy · Your Child&apos;s 2nd Home</div>
          </div>
        </div>
      </div>
      <ReportFooter />
    </div>
  );
});

/** Small overall picture used on cards: average subject rating as a face. */
export function AverageFace({ report, size = 36 }: { report: MonthlyReport; size?: number }) {
  const rated = report.subjects.map((s) => s.rating).filter((r): r is NonNullable<typeof r> => r != null);
  if (!rated.length) return null;
  const avg = Math.round(rated.reduce((a, r) => a + r, 0) / rated.length) as 1 | 2 | 3 | 4 | 5;
  return <Face rating={avg} size={size} />;
}
