"use client";

import { GraduationCap, KeyRound, Plus, Trash2, UserCog } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/client";
import { CREATABLE_ROLES, ROLE_ACCESS, ROLE_LABEL, type Role } from "@/lib/permissions";
import { classLabel, type Student, type UserAccount } from "@/lib/types";
import { StudentPicker } from "./student-picker";
import { useToast } from "./toast";
import { Alert, ConfirmDialog, Modal, Spinner } from "./ui";
import { useUser } from "./user-context";

/** Admin: every account — add, delete and reset passwords (there is no email recovery). */
export function UsersCard() {
  const toast = useToast();
  const { user: me } = useUser();
  const [users, setUsers] = useState<UserAccount[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [resetting, setResetting] = useState<UserAccount | null>(null);
  const [deleting, setDeleting] = useState<UserAccount | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<UserAccount[]>("/api/users").then(setUsers, (e) => toast("error", errorMessage(e)));
  }, [toast]);
  useEffect(load, [load]);

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/users/${deleting.id}`, { method: "DELETE" });
      toast("success", `${deleting.username} deleted`);
      setDeleting(null);
      load();
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const staff = (users ?? []).filter((u) => !u.student_id);
  const students = (users ?? []).filter((u) => u.student_id);

  const row = (u: UserAccount, i: number) => (
    <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="w-6 shrink-0 text-right text-xs text-emerald-900/40 tabular-nums">{i + 1}.</span>
        <div className="min-w-0">
          <span className="font-semibold text-emerald-950">{u.username}</span>
          <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
            {ROLE_LABEL[u.role as Role] ?? u.role}
          </span>
          {u.id === me?.id && <span className="ml-2 text-xs text-emerald-900/45">(you)</span>}
          <div className="mt-0.5 text-xs text-emerald-900/55">
            {u.student_id ? `${u.student_name} · ${classLabel(u.student_class ?? "")}` : ROLE_ACCESS[u.role as Role]}
          </div>
        </div>
      </div>
      <div className="flex gap-1">
        <button className="btn-ghost text-xs" onClick={() => setResetting(u)} title="Reset password">
          <KeyRound className="h-4 w-4" />
          <span className="hidden sm:inline">Reset password</span>
        </button>
        {u.id !== me?.id && (
          <button className="btn-ghost text-xs text-red-600 hover:bg-red-50" onClick={() => setDeleting(u)} title="Delete user">
            <Trash2 className="h-4 w-4" />
            <span className="hidden sm:inline">Delete</span>
          </button>
        )}
      </div>
    </li>
  );

  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold text-emerald-950">
            <UserCog className="h-5 w-5 text-emerald-600" /> User accounts
          </h2>
          <p className="mt-1 text-sm text-emerald-900/60">Who can sign in and what they can see. Everyone can change their own password from the user menu.</p>
        </div>
        <button className="btn-primary" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" /> Add user
        </button>
      </div>

      {!users ? (
        <Spinner className="h-5 w-5 text-emerald-600" />
      ) : (
        <div className="space-y-5">
          <div>
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-emerald-900/55 uppercase">Staff</h3>
            <ul className="divide-y divide-emerald-900/5 rounded-xl border border-emerald-900/10">{staff.map(row)}</ul>
          </div>
          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-emerald-900/55 uppercase">
              <GraduationCap className="h-4 w-4" /> Student logins ({students.length})
            </h3>
            {students.length === 0 ? (
              <p className="rounded-xl border border-dashed border-emerald-900/15 px-4 py-4 text-sm text-emerald-900/55">
                No student logins yet. Click <b>Add user</b>, choose <b>Student</b> and pick the student.
              </p>
            ) : (
              <ul className="max-h-96 divide-y divide-emerald-900/5 overflow-y-auto rounded-xl border border-emerald-900/10">{students.map(row)}</ul>
            )}
          </div>
        </div>
      )}

      {adding && (
        <AddUserModal
          takenStudentIds={students.map((u) => u.student_id!)}
          onClose={() => setAdding(false)}
          onAdded={(name) => {
            toast("success", `${name} can now sign in`);
            setAdding(false);
            load();
          }}
        />
      )}
      {resetting && <ResetPasswordModal user={resetting} onClose={() => setResetting(null)} />}

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this user?"
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        message={
          <>
            <strong>{deleting?.username}</strong> will no longer be able to sign in. Student records are not affected.
          </>
        }
      />
    </section>
  );
}

/** Add an account. With `student` given, it is a student login for that student. */
export function AddUserModal({
  takenStudentIds = [],
  student,
  onClose,
  onAdded,
}: {
  takenStudentIds?: number[];
  student?: Pick<Student, "id" | "name">;
  onClose: () => void;
  onAdded: (username: string) => void;
}) {
  const [form, setForm] = useState({ username: "", password: "", role: student ? "student" : "", studentId: student?.id ?? (null as number | null) });
  const [students, setStudents] = useState<Student[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (student) return;
    api<Student[]>("/api/students").then(setStudents, () => {});
  }, [student]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (form.role === "student" && !form.studentId) return setError("Choose which student this login is for.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/users", { method: "POST", json: form });
      onAdded(form.username.trim().toLowerCase());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const available = students.filter((s) => !takenStudentIds.includes(s.id));

  return (
    <Modal open title={student ? `Create login — ${student.name}` : "Add user"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        {!student && (
          <div>
            <span className="label">Role *</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {CREATABLE_ROLES.map((r) => (
                <label
                  key={r}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 p-2.5 transition-colors ${form.role === r ? "border-emerald-600 bg-emerald-50" : "border-emerald-900/10 hover:border-emerald-300"}`}
                >
                  <input type="radio" name="role" className="mt-1 accent-emerald-700" checked={form.role === r} onChange={() => set("role", r)} required />
                  <span>
                    <span className="block text-sm font-semibold text-emerald-950">{ROLE_LABEL[r]}</span>
                    <span className="text-xs text-emerald-900/60">{ROLE_ACCESS[r]}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
        {form.role === "student" && !student && (
          <div>
            <span className="label">Student *</span>
            <StudentPicker students={available} value={form.studentId} onChange={(id) => set("studentId", id)} />
            {students.length > 0 && available.length === 0 && <p className="mt-1 text-xs text-amber-700">Every student already has a login.</p>}
          </div>
        )}
        <div>
          <label className="label" htmlFor="u-name">
            Username *
          </label>
          <input
            id="u-name"
            className="input"
            required
            autoFocus
            autoCapitalize="none"
            autoComplete="off"
            value={form.username}
            onChange={(e) => set("username", e.target.value)}
            placeholder={form.role === "student" ? "e.g. alihaider01" : "e.g. coordinator"}
          />
          <p className="mt-1 text-xs text-emerald-900/50">Letters, numbers, dot, dash or underscore.</p>
        </div>
        <div>
          <label className="label" htmlFor="u-pass">
            Password *
          </label>
          <input
            id="u-pass"
            className="input"
            type="text"
            required
            minLength={6}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => set("password", e.target.value)}
          />
          <p className="mt-1 text-xs text-emerald-900/50">At least 6 characters. They can change it after signing in.</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-emerald-900/10 pt-4">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn-primary" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} {student ? "Create login" : "Add user"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export function ResetPasswordModal({ user, onClose }: { user: { id: number; username: string }; onClose: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api(`/api/users/${user.id}/password`, { method: "PUT", json: { password } });
      toast("success", `Password for ${user.username} updated`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Reset password — ${user.username}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <Alert kind="error">{error}</Alert>}
        <div>
          <label className="label" htmlFor="reset-pw">
            New password
          </label>
          <input id="reset-pw" type="text" className="input" autoFocus required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="mt-1 text-xs text-emerald-900/50">At least 6 characters. They will be signed out everywhere.</p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn-primary" disabled={busy}>
            {busy && <Spinner className="h-4 w-4" />} Set password
          </button>
        </div>
      </form>
    </Modal>
  );
}
