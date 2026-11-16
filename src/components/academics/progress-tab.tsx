"use client";

import { CheckCircle2, ChevronRight, CircleDashed, Save, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RATING_LABEL, type ProgressSheet, type Rating } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { MONTHS } from "@/lib/format";
import { richPreview } from "@/lib/rich-text";
import { classLabel, type ClassName } from "@/lib/types";
import { Face, RatingPicker } from "../rating-ui";
import { RichTextEditor } from "../rich-text";
import { useToast } from "../toast";
import { Collapsible } from "../collapsible";
import { Alert, EmptyState, Loading, Spinner } from "../ui";

type Row = ProgressSheet["students"][number];
type Draft = {
  ratings: Record<string, { rating: Rating | null; comment: string }>;
  behavior_rating: Rating | null;
  behavior_comment: string;
};

function draftFrom(s: Row): Draft {
  return {
    ratings: Object.fromEntries(s.subjects.map((sub) => [sub, { rating: s.ratings[sub]?.rating ?? null, comment: s.ratings[sub]?.comment ?? "" }])),
    behavior_rating: s.review?.behavior_rating ?? null,
    behavior_comment: s.review?.behavior_comment ?? "",
  };
}

/** How complete a student's month is: subjects rated + behaviour. */
function completion(s: Row) {
  const rated = s.subjects.filter((sub) => s.ratings[sub]?.rating).length;
  const behavior = !!s.review?.behavior_rating;
  return { rated, total: s.subjects.length, behavior, done: s.subjects.length > 0 && rated === s.subjects.length && behavior };
}

/** Monthly progress: class list on the left, the selected student's month on the right (all subjects, behaviour, attendance). */
export function ProgressTab({ cls, year, month, initialStudentId }: { cls: ClassName; year: number; month: number; initialStudentId?: number | null }) {
  const toast = useToast();
  const [sheet, setSheet] = useState<ProgressSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    (keep?: number) =>
      api<ProgressSheet>(`/api/progress?class=${cls}&year=${year}&month=${month}`).then(
        (s) => {
          setSheet(s);
          const next = s.students.find((x) => x.id === keep) ?? s.students[0] ?? null;
          setSelected(next?.id ?? null);
          setDraft(next ? draftFrom(next) : null);
          setDirty(false);
        },
        (e) => setError(errorMessage(e)),
      ),
    [cls, year, month],
  );
  useEffect(() => {
    load(initialStudentId ?? undefined);
  }, [load, initialStudentId]);

  const student = sheet?.students.find((s) => s.id === selected) ?? null;
  const done = useMemo(() => (sheet?.students ?? []).filter((s) => completion(s).done).length, [sheet]);

  function pick(id: number) {
    if (id === selected) return;
    if (dirty && !window.confirm("You have unsaved changes for this student. Leave without saving?")) return;
    const s = sheet?.students.find((x) => x.id === id);
    setSelected(id);
    setDraft(s ? draftFrom(s) : null);
    setDirty(false);
  }

  const update = (fn: (d: Draft) => Draft) => {
    setDraft((d) => (d ? fn(d) : d));
    setDirty(true);
  };

  async function save(goNext: boolean) {
    if (!student || !draft || !sheet) return;
    setSaving(true);
    try {
      await api("/api/progress", {
        method: "PUT",
        json: {
          studentId: student.id,
          year,
          month,
          subjects: Object.entries(draft.ratings).map(([subject, v]) => ({ subject, rating: v.rating, comment: v.comment })),
          review: {
            behavior_rating: draft.behavior_rating,
            behavior_comment: draft.behavior_comment,
          },
        },
      });
      toast("success", `${student.name}: ${MONTHS[month - 1]} progress saved`);
      const i = sheet.students.findIndex((s) => s.id === student.id);
      const next = goNext ? sheet.students[i + 1] : undefined;
      await load(next?.id ?? student.id);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!sheet) return <Loading />;
  if (sheet.students.length === 0) {
    return (
      <div className="card">
        <EmptyState icon={<Users className="h-10 w-10" />} title={`No students in ${classLabel(cls)}`}>
          <Link href="/students?add=1" className="font-semibold text-emerald-700 underline">
            Add a student
          </Link>{" "}
          first.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
      {/* Phones: a compact dropdown instead of the long list. */}
      <div className="lg:hidden">
        <label className="label" htmlFor="pick-student">
          Student · {done} of {sheet.students.length} complete
        </label>
        <select id="pick-student" className="input" value={selected ?? ""} onChange={(e) => pick(Number(e.target.value))}>
          {sheet.students.map((s, i) => (
            <option key={s.id} value={s.id}>
              {i + 1}. {completion(s).done ? "✓ " : ""}
              {s.name}
              {s.roll_no ? ` (Roll ${s.roll_no})` : ""}
            </option>
          ))}
        </select>
      </div>
      <aside className="card hidden self-start overflow-hidden lg:sticky lg:top-24 lg:block">
        <div className="border-b border-emerald-900/10 px-4 py-3">
          <div className="text-sm font-semibold text-emerald-950">
            {classLabel(cls)} · {MONTHS[month - 1]}
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-emerald-900/10">
            <div className="h-full bg-emerald-500" style={{ width: `${(done / sheet.students.length) * 100}%` }} />
          </div>
          <div className="mt-1 text-xs text-emerald-900/55">
            {done} of {sheet.students.length} complete
          </div>
        </div>
        <ul className="max-h-[60vh] divide-y divide-emerald-900/5 overflow-y-auto">
          {sheet.students.map((s, i) => {
            const c = completion(s);
            return (
              <li key={s.id}>
                <button
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition-colors ${
                    s.id === selected ? "bg-emerald-50" : "hover:bg-emerald-50/50"
                  }`}
                  onClick={() => pick(s.id)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-emerald-950">
                      <span className="mr-1.5 text-xs font-normal text-emerald-900/40 tabular-nums">{i + 1}.</span>
                      {s.name}
                    </span>
                    <span className="text-xs text-emerald-900/50">
                      {s.roll_no ? `Roll ${s.roll_no} · ` : ""}
                      {c.total ? `${c.rated}/${c.total} subjects` : "no subjects"}
                      {c.behavior ? " · behaviour ✓" : ""}
                    </span>
                  </span>
                  {c.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <CircleDashed className="h-4 w-4 shrink-0 text-emerald-900/25" />}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {student && draft && (
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/10 bg-emerald-50/50 px-5 py-4">
            <div>
              <h2 className="text-lg font-semibold text-emerald-950">{student.name}</h2>
              <p className="text-sm text-emerald-900/60">
                {student.roll_no ? `Roll ${student.roll_no} · ` : ""}
                {MONTHS[month - 1]} {year}
              </p>
            </div>
            <Link href={`/academics/report?student=${student.id}&month=${year}-${String(month).padStart(2, "0")}`} className="btn-secondary px-3 py-2 text-xs">
              View report
            </Link>
          </div>

          <div className="space-y-3 p-5">
            <Collapsible
              key={`a-${student.id}`}
              variant="panel"
              title="Academics"
              summary={
                student.subjects.length
                  ? `${Object.values(draft.ratings).filter((v) => v.rating).length} of ${student.subjects.length} subjects rated`
                  : "No subjects selected"
              }
            >
              <div className="p-3">
                {student.subjects.length === 0 ? (
                  <Alert kind="warning">
                    No subjects selected for {student.name}.{" "}
                    <Link href={`/students/${student.id}`} className="font-semibold underline">
                      Choose subjects
                    </Link>
                  </Alert>
                ) : (
                  <div className="divide-y divide-emerald-900/5 rounded-xl border border-emerald-900/10">
                    {student.subjects.map((sub) => {
                      const v = draft.ratings[sub] ?? { rating: null, comment: "" };
                      return (
                        <div key={sub} className="grid items-start gap-2 px-3 py-2.5 md:grid-cols-[130px_auto_1fr]">
                          <div className="font-medium text-emerald-950 md:pt-2">{sub}</div>
                          <div className="flex items-center gap-2 md:pt-1">
                            <RatingPicker
                              value={v.rating}
                              size={28}
                              onChange={(r) => update((d) => ({ ...d, ratings: { ...d.ratings, [sub]: { ...v, rating: r } } }))}
                            />
                            <span className="w-16 text-xs text-emerald-900/55">{v.rating ? RATING_LABEL[v.rating] : ""}</span>
                          </div>
                          <RichTextEditor
                            size="sm"
                            label={`${sub} comment`}
                            placeholder="Comment (e.g. Good student, needs to be serious)"
                            value={v.comment}
                            onChange={(html) => update((d) => ({ ...d, ratings: { ...d.ratings, [sub]: { ...(d.ratings[sub] ?? v), comment: html } } }))}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className="mt-1.5 text-xs text-emerald-900/50">
                  Test marks for this month are added under <b>Tests</b> and appear on the report automatically.
                </p>
              </div>
            </Collapsible>

            <Collapsible
              key={`p-${student.id}`}
              variant="panel"
              title="Punctuality & Regularity"
              summary={
                student.attendance.working
                  ? `Whole month: ${student.attendance.pct}% attendance · Punctuality ${student.auto.punctuality ? RATING_LABEL[student.auto.punctuality] : "—"} · Regularity ${student.auto.regularity ? RATING_LABEL[student.auto.regularity] : "—"}`
                  : "No attendance marked this month yet"
              }
            >
              <div className="p-3">
                <div>
                  <p className="text-sm text-emerald-900/70">
                    {student.attendance.working
                      ? `Whole of ${MONTHS[month - 1]}: ${student.attendance.working} school days marked — ${student.attendance.present} present, ${student.attendance.late} late, ${student.attendance.absent} absent (${student.attendance.pct}%).`
                      : `No attendance marked in ${MONTHS[month - 1]} yet.`}
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ["Punctuality", student.auto.punctuality],
                        ["Regularity", student.auto.regularity],
                      ] as const
                    ).map(([label, auto]) => (
                      <div key={label} className="flex items-center gap-2 rounded-lg bg-emerald-50/60 px-3 py-2">
                        {auto ? (
                          <Face rating={auto} size={26} />
                        ) : (
                          <span className="h-[26px] w-[26px] rounded-full border-2 border-dashed border-emerald-900/15" />
                        )}
                        <div>
                          <div className="text-xs font-semibold text-emerald-900/60">{label}</div>
                          <div className="text-sm font-semibold text-emerald-950">{auto ? RATING_LABEL[auto] : "No attendance yet"}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-emerald-900/50">
                    Worked out automatically from the whole month&apos;s attendance: Regularity from attendance %, Punctuality from the share of attended days
                    that were on time (95%+ Excellent, 85%+ Good, 75%+ Medium, 60%+ Poor).
                  </p>
                </div>
              </div>
            </Collapsible>

            <Collapsible
              key={`b-${student.id}`}
              variant="panel"
              title="Behaviour (coordinator)"
              summary={
                draft.behavior_rating
                  ? `${RATING_LABEL[draft.behavior_rating]}${draft.behavior_comment ? ` — “${richPreview(draft.behavior_comment)}”` : ""}`
                  : "Not rated yet"
              }
            >
              <div className="p-3">
                <div className="grid items-start gap-3 md:grid-cols-[auto_1fr]">
                  <div className="flex items-center gap-2 md:pt-1">
                    <RatingPicker value={draft.behavior_rating} size={32} onChange={(r) => update((d) => ({ ...d, behavior_rating: r }))} />
                    <span className="w-16 text-xs text-emerald-900/55">{draft.behavior_rating ? RATING_LABEL[draft.behavior_rating] : ""}</span>
                  </div>
                  <RichTextEditor
                    label="Behaviour comment"
                    placeholder="Comment (e.g. Respectful and attentive in class)"
                    value={draft.behavior_comment}
                    onChange={(html) => update((d) => ({ ...d, behavior_comment: html }))}
                  />
                </div>
              </div>
            </Collapsible>
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-900/10 bg-white/95 px-5 py-3 backdrop-blur">
            <span className={`text-xs ${dirty ? "font-semibold text-amber-700" : "text-emerald-900/50"}`}>
              {dirty ? "Unsaved changes" : "All changes saved"}
            </span>
            <div className="flex gap-2">
              <button className="btn-secondary" disabled={saving || !dirty} onClick={() => save(false)}>
                {saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save
              </button>
              <button className="btn-primary" disabled={saving} onClick={() => save(true)}>
                Save &amp; next <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
