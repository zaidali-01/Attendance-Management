"use client";

import { ClipboardCheck, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SUBJECTS, type Test, type TestDetail } from "@/lib/academics";
import { api, errorMessage } from "@/lib/client";
import { formatDate, MONTHS, todayYmd } from "@/lib/format";
import { classLabel, type ClassName } from "@/lib/types";
import { useToast } from "../toast";
import { Alert, ConfirmDialog, EmptyState, Loading, Modal, Spinner } from "../ui";

/** Tests for a class in a month: create them and enter marks. */
export function TestsTab({ cls, year, month }: { cls: ClassName; year: number; month: number }) {
  const toast = useToast();
  const [tests, setTests] = useState<Test[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Test | "new" | null>(null);
  const [marking, setMarking] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<Test | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Test[]>(`/api/tests?class=${cls}&year=${year}&month=${month}`).then(setTests, (e) => setError(errorMessage(e)));
  }, [cls, year, month]);
  useEffect(load, [load]);

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/tests/${deleting.id}`, { method: "DELETE" });
      toast("success", `${deleting.title} deleted`);
      setDeleting(null);
      load();
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-emerald-900/65">
          Tests for <b>{classLabel(cls)}</b> in {MONTHS[month - 1]} {year}. Marks show on each student&apos;s monthly report.
        </p>
        <button className="btn-primary" onClick={() => setEditing("new")}>
          <Plus className="h-4 w-4" /> New test
        </button>
      </div>

      {error && <Alert kind="error">{error}</Alert>}
      {!tests ? (
        !error && <Loading />
      ) : tests.length === 0 ? (
        <div className="card">
          <EmptyState icon={<ClipboardCheck className="h-10 w-10" />} title="No tests this month">
            Click <b>New test</b> to add one, then enter the marks.
          </EmptyState>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tests.map((t) => {
            const complete = t.students > 0 && t.marked >= t.students;
            return (
              <div key={t.id} className="card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">{t.subject}</span>
                    <h3 className="mt-1.5 truncate font-semibold text-emerald-950">{t.title}</h3>
                    <p className="text-xs text-emerald-900/55">
                      {formatDate(t.test_date)} · out of {t.total_marks}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <button className="rounded-md p-1.5 text-emerald-800 hover:bg-emerald-50" onClick={() => setEditing(t)} aria-label="Edit test">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button className="rounded-md p-1.5 text-red-500 hover:bg-red-50" onClick={() => setDeleting(t)} aria-label="Delete test">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className={complete ? "font-semibold text-emerald-700" : "text-amber-700"}>
                    {t.marked} / {t.students} marks entered
                  </span>
                  {t.average != null && <span className="text-emerald-900/60">Class average {t.average}%</span>}
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-emerald-900/10">
                  <div className={`h-full ${complete ? "bg-emerald-500" : "bg-amber-400"}`} style={{ width: `${t.students ? (t.marked / t.students) * 100 : 0}%` }} />
                </div>
                <button className={`${complete ? "btn-secondary" : "btn-primary"} mt-4 w-full text-xs`} onClick={() => setMarking(t.id)}>
                  {complete ? "View / edit marks" : "Enter marks"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={editing !== null} title={editing === "new" ? "New test" : "Edit test"} onClose={() => setEditing(null)}>
        {editing !== null && (
          <TestForm
            cls={cls}
            test={editing === "new" ? null : editing}
            defaultDate={todayYmd()}
            onCancel={() => setEditing(null)}
            onSaved={(id, isNew) => {
              setEditing(null);
              load();
              if (isNew) setMarking(id);
            }}
          />
        )}
      </Modal>
      <Modal open={marking !== null} title="Test marks" onClose={() => setMarking(null)} wide>
        {marking !== null && (
          <MarksSheet
            testId={marking}
            onDone={() => {
              setMarking(null);
              load();
            }}
          />
        )}
      </Modal>
      <ConfirmDialog
        open={!!deleting}
        title="Delete test?"
        message={deleting && <>“{deleting.title}” and all of its marks will be deleted.</>}
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </div>
  );
}

function TestForm({
  cls,
  test,
  defaultDate,
  onCancel,
  onSaved,
}: {
  cls: ClassName;
  test: Test | null;
  defaultDate: string;
  onCancel: () => void;
  onSaved: (id: number, isNew: boolean) => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({
    subject: test?.subject ?? "",
    title: test?.title ?? "",
    test_date: test?.test_date ?? defaultDate,
    total_marks: test ? String(test.total_marks) : "25",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = { ...form, class_name: test?.class_name ?? cls, title: form.title.trim() || `${form.subject} test`, total_marks: Number(form.total_marks) };
      if (test) {
        await api(`/api/tests/${test.id}`, { method: "PUT", json: body });
        toast("success", "Test saved");
        onSaved(test.id, false);
      } else {
        const { id } = await api<{ id: number }>("/api/tests", { method: "POST", json: body });
        toast("success", "Test added — now enter the marks");
        onSaved(id, true);
      }
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <Alert kind="error">{error}</Alert>}
      <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900/75">For {classLabel(test?.class_name ?? cls)} — every student of the class who studies the subject.</p>
      <div>
        <label className="label" htmlFor="t-subject">Subject *</label>
        <select id="t-subject" className="input" required value={form.subject} onChange={(e) => set("subject", e.target.value)}>
          <option value="" disabled>
            Choose a subject
          </option>
          {SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="t-title">Test name</label>
        <input id="t-title" className="input" maxLength={80} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder={form.subject ? `${form.subject} test` : "e.g. Chapter 3 test"} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="t-date">Date *</label>
          <input id="t-date" type="date" className="input" required value={form.test_date} onChange={(e) => set("test_date", e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="t-total">Total marks *</label>
          <input id="t-total" type="number" min={1} max={1000} step="any" className="input" required value={form.total_marks} onChange={(e) => set("total_marks", e.target.value)} />
        </div>
      </div>
      <div className="flex justify-end gap-2 border-t border-emerald-900/10 pt-4">
        <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button className="btn-primary" disabled={busy}>
          {busy && <Spinner className="h-4 w-4" />} {test ? "Save" : "Add test"}
        </button>
      </div>
    </form>
  );
}

/** Marks for every student: type a number or tick Absent. Enter moves to the next student. */
function MarksSheet({ testId, onDone }: { testId: number; onDone: () => void }) {
  const toast = useToast();
  const [test, setTest] = useState<TestDetail | null>(null);
  const [values, setValues] = useState<Record<number, { marks: string; absent: boolean }>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<TestDetail>(`/api/tests/${testId}`).then(
      (t) => {
        setTest(t);
        setValues(Object.fromEntries(t.roster.map((r) => [r.id, { marks: r.marks == null ? "" : String(r.marks), absent: r.absent }])));
      },
      (e) => setError(errorMessage(e)),
    );
  }, [testId]);

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!test) return <Loading />;

  const invalid = test.roster.filter((r) => {
    const v = values[r.id];
    if (!v || v.absent || v.marks === "") return false;
    const n = Number(v.marks);
    return !Number.isFinite(n) || n < 0 || n > test.total_marks;
  });

  async function save() {
    if (!test) return;
    setBusy(true);
    try {
      await api(`/api/tests/${test.id}/marks`, {
        method: "PUT",
        json: { marks: test.roster.map((r) => ({ studentId: r.id, marks: values[r.id]?.marks === "" ? null : Number(values[r.id]?.marks), absent: values[r.id]?.absent ?? false })) },
      });
      toast("success", "Marks saved");
      onDone();
    } catch (e) {
      toast("error", errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-3 rounded-xl bg-emerald-50 px-4 py-3">
        <div className="font-semibold text-emerald-950">
          {test.title} · {test.subject}
        </div>
        <div className="text-sm text-emerald-900/65">
          {classLabel(test.class_name)} · {formatDate(test.test_date)} · out of {test.total_marks}
        </div>
      </div>
      {test.roster.length === 0 ? (
        <Alert kind="warning">No student in {classLabel(test.class_name)} has {test.subject} selected. Add the subject to students on their profile first.</Alert>
      ) : (
        <div className="max-h-[55vh] overflow-y-auto rounded-xl border border-emerald-900/10">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-emerald-50 text-left text-xs font-semibold tracking-wide text-emerald-900/60 uppercase">
              <tr>
                <th className="w-10 px-3 py-2 whitespace-nowrap">Sr #</th>
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Marks</th>
                <th className="px-3 py-2 text-center">Absent</th>
                <th className="px-3 py-2 text-right">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-emerald-900/5">
              {test.roster.map((r, i) => {
                const v = values[r.id] ?? { marks: "", absent: false };
                const n = Number(v.marks);
                const bad = invalid.some((x) => x.id === r.id);
                return (
                  <tr key={r.id}>
                    <td className="px-3 py-2 text-xs text-emerald-900/45 tabular-nums">{i + 1}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-emerald-950">{r.name}</div>
                      {r.roll_no && <div className="text-xs text-emerald-900/50">Roll {r.roll_no}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1.5">
                        <input
                          id={`mark-${i}`}
                          type="number"
                          inputMode="decimal"
                          step="any"
                          min={0}
                          max={test.total_marks}
                          disabled={v.absent}
                          className={`input w-24 py-1.5 ${bad ? "border-red-400 ring-2 ring-red-200" : ""}`}
                          value={v.absent ? "" : v.marks}
                          onChange={(e) => setValues((all) => ({ ...all, [r.id]: { ...v, marks: e.target.value } }))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              document.getElementById(`mark-${i + 1}`)?.focus();
                            }
                          }}
                        />
                        <span className="text-xs text-emerald-900/50">/ {test.total_marks}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-red-600"
                        checked={v.absent}
                        onChange={(e) => setValues((all) => ({ ...all, [r.id]: { ...v, absent: e.target.checked } }))}
                        aria-label={`${r.name} absent`}
                      />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums text-emerald-900/70">
                      {v.absent ? "—" : v.marks !== "" && Number.isFinite(n) && !bad ? `${Math.round((n / test.total_marks) * 1000) / 10}%` : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {invalid.length > 0 && (
        <p className="mt-2 text-xs font-semibold text-red-600">
          Marks must be between 0 and {test.total_marks} ({invalid.length} to fix).
        </p>
      )}
      <div className="mt-4 flex items-center justify-between gap-2">
        <span className="text-xs text-emerald-900/50">Leave empty if not entered yet. Press Enter to go to the next student.</span>
        <div className="flex gap-2">
          <button className="btn-secondary" onClick={onDone} disabled={busy}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save} disabled={busy || invalid.length > 0 || test.roster.length === 0}>
            {busy && <Spinner className="h-4 w-4" />} Save marks
          </button>
        </div>
      </div>
    </div>
  );
}
