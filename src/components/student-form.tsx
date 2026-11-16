"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { SUBJECTS } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { money } from "@/lib/format";
import { challanFeeFor, CLASSES, classLabel, type ClassName, type Settings, type Student } from "@/lib/types";
import { Alert, Segmented, Spinner, Toggle } from "./ui";

type FormState = {
  name: string;
  class_name: ClassName | "";
  roll_no: string;
  monthly_fee: string;
  admission_form: boolean;
  subjects: string[];
};

/** Common subject groups, one click to select. */
const PRESETS: { label: string; subjects: string[] }[] = [
  { label: "Science (Biology)", subjects: ["Math", "English", "Physics", "Chemistry", "Biology", "Urdu", "Pak Studies", "Islamiat", "Tarjuma"] },
  { label: "Science (Computer)", subjects: ["Math", "English", "Physics", "Chemistry", "Computer", "Urdu", "Pak Studies", "Islamiat", "Tarjuma"] },
  { label: "ICS (Statistics)", subjects: ["Math", "English", "Physics", "Computer", "Statistics", "Urdu", "Pak Studies", "Islamiat", "Tarjuma"] },
];

export type SavedStudent = Student;

/** Add or edit a student. */
export function StudentForm({
  student,
  settings,
  onSaved,
  onCancel,
}: {
  student: Student | null;
  settings: Settings;
  onSaved: (s: SavedStudent) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>({
    name: student?.name ?? "",
    class_name: student?.class_name ?? "",
    roll_no: student?.roll_no ?? "",
    monthly_fee: student ? String(student.monthly_fee || "") : "",
    admission_form: student?.admission_form ?? false,
    subjects: student?.subjects ?? [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggleSubject = (s: string) => set("subjects", form.subjects.includes(s) ? form.subjects.filter((x) => x !== s) : [...form.subjects, s]);
  const challanFee = form.class_name ? challanFeeFor(settings, form.class_name) : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.class_name) return setError("Choose the class.");
    setBusy(true);
    setError(null);
    try {
      const saved = await api<SavedStudent>(student ? `/api/students/${student.id}` : "/api/students", {
        method: student ? "PUT" : "POST",
        json: { ...form, monthly_fee: form.monthly_fee === "" ? "" : Number(form.monthly_fee) },
      });
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      {error && <Alert kind="error">{error}</Alert>}
      <div>
        <label className="label" htmlFor="s-name">Full name *</label>
        <input id="s-name" className="input" required autoFocus value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Ali Haider" />
      </div>
      <div>
        <span className="label">Class *</span>
        <Segmented
          value={form.class_name as ClassName}
          options={CLASSES.map((c) => ({ value: c, label: c === "other" ? "Other" : c }))}
          onChange={(v) => {
            setForm((f) => ({ ...f, class_name: v, monthly_fee: f.monthly_fee || (student ? f.monthly_fee : String(challanFeeFor(settings, v))) }));
          }}
        />
        {form.class_name && <p className="mt-1 text-xs text-emerald-900/50">{classLabel(form.class_name)}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="s-roll">Roll #</label>
          <input id="s-roll" className="input" value={form.roll_no} onChange={(e) => set("roll_no", e.target.value)} placeholder="e.g. 01" />
        </div>
        <div>
          <label className="label" htmlFor="s-fee">Monthly fee (Rs) *</label>
          <input
            id="s-fee"
            className="input"
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            required
            value={form.monthly_fee}
            onChange={(e) => set("monthly_fee", e.target.value)}
            placeholder="e.g. 9500"
          />
        </div>
      </div>
      <p className="-mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900/70">
        This is what the student actually pays and is used when marking the fee as paid.
        {challanFee != null && <> The challan for {classLabel(form.class_name)} always shows {money(challanFee)}.</>}
      </p>

      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="label mb-0">Subjects</span>
          <div className="flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/25 hover:bg-emerald-50" onClick={() => set("subjects", p.subjects)}>
                {p.label}
              </button>
            ))}
            <button type="button" className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-emerald-900/50 hover:bg-emerald-50" onClick={() => set("subjects", [])}>
              Clear
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SUBJECTS.map((s) => {
            const on = form.subjects.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => toggleSubject(s)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors ring-inset ${
                  on ? "bg-emerald-700 text-white ring-emerald-700" : "bg-white text-emerald-900/70 ring-emerald-900/15 hover:bg-emerald-50"
                }`}
              >
                {on && <Check className="h-3 w-3" />} {s}
              </button>
            );
          })}
        </div>
        <p className="mt-1 text-xs text-emerald-900/50">{form.subjects.length} selected · used for monthly progress, tests and reports.</p>
      </div>

      <div className="rounded-xl border border-emerald-900/10 p-3">
        <Toggle checked={form.admission_form} onChange={(v) => set("admission_form", v)} label="Admission form submitted" />
      </div>
      <div className="flex justify-end gap-2 border-t border-emerald-900/10 pt-4">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />}
          {student ? "Save changes" : "Add student"}
        </button>
      </div>
    </form>
  );
}
