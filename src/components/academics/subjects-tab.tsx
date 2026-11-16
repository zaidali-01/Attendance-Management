"use client";

import { Link2, UserRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { SubjectTeacherRow } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { classLabel, type ClassName } from "@/lib/types";
import { useToast } from "../toast";
import { Alert, Loading, Spinner } from "../ui";

type Employee = { id: number; name: string; category: string };

/** Who teaches each subject of a class (teachers come from the Employee Attendance Portal). */
export function SubjectsTab({ cls }: { cls: ClassName }) {
  const toast = useToast();
  const [rows, setRows] = useState<SubjectTeacherRow[] | null>(null);
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(() => {
    api<SubjectTeacherRow[]>(`/api/subject-teachers?class=${cls}`).then(setRows, (e) => setError(errorMessage(e)));
  }, [cls]);
  useEffect(load, [load]);
  useEffect(() => {
    api<Employee[]>("/api/link/employees").then(setEmployees, (e) => setLinkError(errorMessage(e)));
  }, []);

  async function assign(r: SubjectTeacherRow, teacherId: string) {
    const emp = employees?.find((e) => String(e.id) === teacherId);
    setSaving(r.subject);
    try {
      await api("/api/subject-teachers", { method: "PUT", json: { class_name: cls, subject: r.subject, teacherId: emp?.id ?? null, teacherName: emp?.name ?? null } });
      setRows((list) => list?.map((x) => (x.subject === r.subject ? { ...x, teacher_id: emp?.id ?? null, teacher_name: emp?.name ?? null } : x)) ?? null);
      toast("success", emp ? `${emp.name} teaches ${r.subject} in ${classLabel(cls)}` : `${r.subject}: teacher removed`);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(null);
    }
  }

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!rows) return <Loading />;
  const shown = showAll ? rows : rows.filter((r) => r.students > 0 || r.teacher_id);

  return (
    <div className="space-y-4">
      {linkError && (
        <Alert kind="warning">
          {linkError}
        </Alert>
      )}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-emerald-900/10 px-5 py-4">
          <div>
            <h2 className="font-semibold text-emerald-950">Subjects &amp; teachers · {classLabel(cls)}</h2>
            <p className="text-sm text-emerald-900/60">The teacher adds tests, marks, monthly ratings and comments for their subject from their login in the Employee Attendance Portal.</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-emerald-900/60">
            <input type="checkbox" className="accent-emerald-700" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show all subjects
          </label>
        </div>
        {shown.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-emerald-900/55">
            No student in {classLabel(cls)} has subjects yet. Choose subjects when editing a student, or tick “Show all subjects”.
          </p>
        ) : (
          <ul className="divide-y divide-emerald-900/5">
            {shown.map((r) => (
              <li key={r.subject} className="grid items-center gap-3 px-5 py-3 sm:grid-cols-[1fr_auto_minmax(220px,300px)]">
                <div>
                  <div className="font-medium text-emerald-950">{r.subject}</div>
                  <div className="text-xs text-emerald-900/55">
                    {r.students} student{r.students === 1 ? "" : "s"}
                  </div>
                </div>
                <div className="text-xs">
                  {r.teacher_name ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                      <UserRound className="h-3 w-3" /> {r.teacher_name}
                    </span>
                  ) : (
                    <span className="text-amber-700">No teacher</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="input py-2"
                    value={r.teacher_id ?? ""}
                    disabled={!employees || saving === r.subject}
                    onChange={(e) => assign(r, e.target.value)}
                    aria-label={`Teacher for ${r.subject}`}
                  >
                    <option value="">{employees ? "— No teacher —" : linkError ? "Not linked" : "Loading teachers…"}</option>
                    {r.teacher_id && !employees?.some((e) => e.id === r.teacher_id) && <option value={r.teacher_id}>{r.teacher_name}</option>}
                    {employees?.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                        {e.category === "management" ? " (Management)" : ""}
                      </option>
                    ))}
                  </select>
                  {saving === r.subject && <Spinner className="h-4 w-4 text-emerald-700" />}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-xs text-emerald-900/50">
        <Link2 className="h-3.5 w-3.5" /> Teachers are the employees in the Employee Attendance Portal. Each teacher signs in there with their employee login.
      </p>
    </div>
  );
}
