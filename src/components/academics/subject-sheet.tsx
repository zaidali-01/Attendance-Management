"use client";

import { Save } from "lucide-react";
import { useState } from "react";
import { RATING_LABEL, type Rating, type SubjectSheet } from "@/lib/academics";
import { MONTHS } from "@/lib/format";
import { RatingPicker } from "../rating-ui";
import { Spinner } from "../ui";

type Entry = { rating: Rating | null; comment: string };

/**
 * One subject for the whole class: click a face and write a comment for each student, then save.
 * (The same sheet teachers use from the Employee Attendance Portal.)
 */
export function SubjectSheetEditor({ sheet, onSave }: { sheet: SubjectSheet; onSave: (entries: { studentId: number; rating: Rating | null; comment: string }[]) => Promise<void> }) {
  const [values, setValues] = useState<Record<number, Entry>>(() => Object.fromEntries(sheet.students.map((s) => [s.id, { rating: s.rating, comment: s.comment ?? "" }])));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const rated = sheet.students.filter((s) => values[s.id]?.rating).length;

  const set = (id: number, patch: Partial<Entry>) => {
    setValues((v) => ({ ...v, [id]: { ...v[id], ...patch } }));
    setDirty(true);
  };

  async function save() {
    setSaving(true);
    try {
      await onSave(sheet.students.map((s) => ({ studentId: s.id, rating: values[s.id]?.rating ?? null, comment: values[s.id]?.comment ?? "" })));
      setDirty(false);
    } finally {
      setSaving(false);
    }
  }

  if (sheet.students.length === 0) {
    return <p className="px-5 py-10 text-center text-sm text-emerald-900/55">No student in this class has {sheet.subject} selected yet.</p>;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-900/10 px-4 py-3 text-sm sm:px-5">
        <span className="text-emerald-900/65">
          Performance for <b className="text-emerald-950">{MONTHS[sheet.month - 1]}</b> · {rated} of {sheet.students.length} rated
        </span>
        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-emerald-900/10">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(rated / sheet.students.length) * 100}%` }} />
        </div>
      </div>
      <ul className="divide-y divide-emerald-900/5">
        {sheet.students.map((s) => {
          const v = values[s.id] ?? { rating: null, comment: "" };
          return (
            <li key={s.id} className="grid items-center gap-2 px-4 py-3 sm:px-5 lg:grid-cols-[200px_auto_1fr]">
              <div className="min-w-0">
                <div className="truncate font-medium text-emerald-950">{s.name}</div>
                <div className="text-xs text-emerald-900/50">{s.roll_no ? `Roll ${s.roll_no}` : "No roll #"}</div>
              </div>
              <div className="flex items-center gap-2">
                <RatingPicker value={v.rating} size={28} onChange={(r) => set(s.id, { rating: r })} />
                <span className="w-16 text-xs text-emerald-900/55">{v.rating ? RATING_LABEL[v.rating] : ""}</span>
              </div>
              <input
                className="input py-2"
                maxLength={300}
                placeholder="Comment (e.g. Hard working, keep it up)"
                value={v.comment}
                onChange={(e) => set(s.id, { comment: e.target.value })}
              />
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-emerald-900/10 bg-white/95 px-4 py-3 backdrop-blur sm:px-5">
        <span className={`text-xs ${dirty ? "font-semibold text-amber-700" : "text-emerald-900/50"}`}>{dirty ? "Unsaved changes" : "All changes saved"}</span>
        <button className="btn-primary" disabled={saving || !dirty} onClick={save}>
          {saving ? <Spinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save
        </button>
      </div>
    </div>
  );
}
