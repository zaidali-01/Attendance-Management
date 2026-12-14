"use client";

import { ChevronDown, History, Search, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "@/lib/client";
import { ROLE_LABEL } from "@/lib/permissions";
import { Alert, Spinner } from "./ui";

interface Change {
  field: string;
  before: unknown;
  after: unknown;
}
interface Entry {
  id: number;
  at: string;
  username: string;
  role: string;
  method: string;
  path: string;
  action: string;
  target: string | null;
  changes: Change[];
  details: { body?: unknown; query?: unknown; removed?: unknown; page?: string };
  ip: string | null;
}
interface Page {
  entries: Entry[];
  more: boolean;
  users: { username: string; role: string }[] | null;
}

const ROLE_TONE: Record<string, string> = {
  admin: "bg-emerald-700 text-white",
  manager1: "bg-sky-600 text-white",
  manager2: "bg-violet-600 text-white",
};
const roleLabel = (r: string) => (ROLE_LABEL as Record<string, string>)[r] ?? r.replace(/^./, (c) => c.toUpperCase());

/** "monthly_salary" / "bonusMinDays" -> "Monthly salary" / "Bonus min days" */
function fieldLabel(k: string): string {
  if (!/^[a-z][A-Za-z0-9_]*$/.test(k)) return k; // already readable, e.g. a student's name
  const words = k
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .trim();
  return words.replace(/^./, (c) => c.toUpperCase());
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
function shortDate(s: string): string {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** A value as a short, readable text. */
function plain(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return v.toLocaleString();
  if (typeof v === "string") {
    if (DATE.test(v)) return shortDate(v);
    if (/^-?\d+(\.\d+)?$/.test(v) && v.length < 16) return Number(v).toLocaleString();
    // Plain status words ("late", "cash", "automatic (from the machine)") start with a capital.
    return /^[a-z][a-z ()-]*$/.test(v) ? v[0].toUpperCase() + v.slice(1) : v;
  }
  if (Array.isArray(v)) return v.length ? v.map(plain).join("; ") : "none";
  if (typeof v === "object")
    return Object.entries(v as Record<string, unknown>)
      .map(([k, x]) => `${fieldLabel(k)}: ${plain(x)}`)
      .join(", ");
  return String(v);
}

function dayHeading(d: Date): string {
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Settings › Activity log (admin only): who changed what, and when. */
export function ActivityLog() {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [users, setUsers] = useState<Page["users"]>(null);
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({ user: "", q: "", from: "", to: "" });
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<number | null>(null);

  const query = useCallback(
    (before?: number) => {
      const p = new URLSearchParams();
      for (const [k, v] of Object.entries(filters)) if (v) p.set(k, v);
      if (before) p.set("before", String(before));
      return `/api/audit?${p}`;
    },
    [filters],
  );

  useEffect(() => {
    let live = true;
    api<Page>(query()).then(
      (r) => {
        if (!live) return;
        setEntries(r.entries);
        setMore(r.more);
        if (r.users) setUsers(r.users);
        setError(null);
      },
      (e) => live && setError(errorMessage(e)),
    );
    return () => {
      live = false;
    };
  }, [query]);

  // Search as you type, after a short pause.
  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => (f.q === search.trim() ? f : { ...f, q: search.trim() })), 350);
    return () => clearTimeout(t);
  }, [search]);

  async function loadMore() {
    if (!entries?.length) return;
    setLoadingMore(true);
    try {
      const r = await api<Page>(query(entries[entries.length - 1].id));
      setEntries([...entries, ...r.entries]);
      setMore(r.more);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  }

  const groups = useMemo(() => {
    const out: { day: string; items: Entry[] }[] = [];
    for (const e of entries ?? []) {
      const day = dayHeading(new Date(e.at));
      if (out.at(-1)?.day === day) out.at(-1)!.items.push(e);
      else out.push({ day, items: [e] });
    }
    return out;
  }, [entries]);

  const filtered = !!(filters.user || filters.q || filters.from || filters.to);

  return (
    <section className="card overflow-hidden">
      <div className="border-b border-emerald-900/10 bg-emerald-50/50 px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold text-emerald-950">
          <History className="h-5 w-5 text-emerald-600" /> Activity log
        </h2>
        <p className="mt-1 text-sm text-emerald-900/60">Every change made in this portal: who made it, when, and what it changed. Kept for two years.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 border-b border-emerald-900/10 px-5 py-4 lg:grid-cols-[1fr_1.4fr_auto_auto]">
        <div className="col-span-2 sm:col-span-1">
          <label className="label" htmlFor="log-user">User</label>
          <select id="log-user" className="input" value={filters.user} onChange={(e) => setFilters({ ...filters, user: e.target.value })}>
            <option value="">Everyone</option>
            {(users ?? []).map((u) => (
              <option key={u.username} value={u.username}>
                {u.username} ({roleLabel(u.role)})
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="label" htmlFor="log-q">Search</label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-emerald-900/40" />
            <input id="log-q" className="input pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. salary, a name, attendance" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="log-from">From</label>
          <input id="log-from" type="date" className="input" value={filters.from} max={filters.to || undefined} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="log-to">To</label>
          <input id="log-to" type="date" className="input" value={filters.to} min={filters.from || undefined} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
        </div>
        {filtered && (
          <div className="col-span-2 lg:col-span-4">
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
              onClick={() => {
                setSearch("");
                setFilters({ user: "", q: "", from: "", to: "" });
              }}
            >
              <X className="h-3.5 w-3.5" /> Clear filters
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-5">
          <Alert kind="error">{error}</Alert>
        </div>
      )}
      {!entries ? (
        !error && (
          <div className="flex items-center justify-center gap-2 py-14 text-sm text-emerald-900/60">
            <Spinner /> Loading…
          </div>
        )
      ) : entries.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <History className="mx-auto h-9 w-9 text-emerald-900/25" />
          <p className="mt-2 font-semibold text-emerald-950">{filtered ? "Nothing matches these filters" : "No activity yet"}</p>
          <p className="text-sm text-emerald-900/55">{filtered ? "Try another user, word or dates." : "Changes appear here as soon as someone makes one."}</p>
        </div>
      ) : (
        <div>
          {groups.map((g) => (
            <div key={g.day}>
              <div className="sticky top-0 z-[1] border-y border-emerald-900/10 bg-emerald-50/95 px-5 py-1.5 text-xs font-semibold tracking-wide text-emerald-900/60 uppercase backdrop-blur first:border-t-0">
                {g.day}
              </div>
              <ul className="divide-y divide-emerald-900/5">
                {g.items.map((e) => (
                  <LogRow key={e.id} entry={e} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)} />
                ))}
              </ul>
            </div>
          ))}
          {more && (
            <div className="border-t border-emerald-900/10 p-4 text-center">
              <button className="btn-secondary" onClick={loadMore} disabled={loadingMore}>
                {loadingMore && <Spinner className="h-4 w-4" />} Show older activity
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function LogRow({ entry: e, open, onToggle }: { entry: Entry; open: boolean; onToggle: () => void }) {
  const at = new Date(e.at);
  const body = e.details.body;
  const bodyPairs =
    body && typeof body === "object" && !Array.isArray(body)
      ? Object.entries(body as Record<string, unknown>).filter(([, v]) => v !== null && v !== "" && !(Array.isArray(v) && v.length === 0))
      : [];
  const removedPairs =
    e.details.removed && typeof e.details.removed === "object" ? Object.entries(e.details.removed as Record<string, unknown>).filter(([k]) => k !== "id") : [];
  const queryPairs = e.details.query && typeof e.details.query === "object" ? Object.entries(e.details.query as Record<string, unknown>) : [];
  const preview = e.changes.length
    ? e.changes.slice(0, 2).map((c) => `${fieldLabel(c.field)}: ${plain(c.before)} → ${plain(c.after)}`)
    : bodyPairs
        .filter(([, v]) => typeof v !== "object")
        .slice(0, 3)
        .map(([k, v]) => `${fieldLabel(k)}: ${plain(v)}`);
  const hasDetails = e.changes.length > 0 || bodyPairs.length > 0 || removedPairs.length > 0 || queryPairs.length > 0;

  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-emerald-50/40">
        <span
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold uppercase ${ROLE_TONE[e.role] ?? "bg-amber-500 text-white"}`}
          aria-hidden
        >
          {e.username.slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-emerald-950">
            <b className="font-semibold">{e.action}</b>
            {e.target && <span className="text-emerald-900/80"> · {e.target}</span>}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-emerald-900/60">
            <span>
              by <b className="font-semibold text-emerald-900/80">{e.username}</b>
            </span>
            <span className="rounded-full bg-emerald-900/5 px-1.5 py-px text-[11px] font-semibold text-emerald-900/65">{roleLabel(e.role)}</span>
          </span>
          {!open && preview.length > 0 && <span className="mt-1 block truncate text-xs text-emerald-900/55">{preview.join(" · ")}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="text-xs font-medium text-emerald-900/60 tabular-nums">
            {at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
          </span>
          {hasDetails && <ChevronDown className={`h-4 w-4 text-emerald-900/40 transition-transform ${open ? "rotate-180" : ""}`} />}
        </span>
      </button>

      {open && (
        <div className="space-y-3 px-5 pb-4 sm:pl-16">
          {e.changes.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-emerald-900/10">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="bg-emerald-50/70 text-left text-xs text-emerald-900/60">
                  <tr>
                    <th className="px-3 py-2 font-semibold">What changed</th>
                    <th className="px-3 py-2 font-semibold">Before</th>
                    <th className="px-3 py-2 font-semibold">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-emerald-900/5">
                  {e.changes.map((c) => (
                    <tr key={c.field} className="align-top">
                      <td className="px-3 py-2 font-medium text-emerald-950">{fieldLabel(c.field)}</td>
                      <td className="px-3 py-2 break-words text-red-700/90">{plain(c.before)}</td>
                      <td className="px-3 py-2 break-words text-emerald-800">{plain(c.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {e.changes.length === 0 && bodyPairs.length > 0 && <Pairs title="Details" pairs={bodyPairs} />}
          {removedPairs.length > 0 && <Pairs title="What was removed" pairs={removedPairs} />}
          {queryPairs.length > 0 && e.changes.length === 0 && <Pairs title="For" pairs={queryPairs} />}
          <p className="text-[11px] text-emerald-900/45">
            {at.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true })}
            {e.ip && ` · from ${e.ip}`} · {e.method} {e.path}
          </p>
        </div>
      )}
    </li>
  );
}

function Pairs({ title, pairs }: { title: string; pairs: [string, unknown][] }) {
  return (
    <div className="rounded-xl bg-emerald-50/60 p-3">
      <div className="mb-1.5 text-xs font-semibold text-emerald-900/60">{title}</div>
      <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(8rem,max-content)_1fr]">
        {pairs.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-emerald-900/60">{fieldLabel(k)}</dt>
            <dd className="min-w-0 break-words text-emerald-950">
              {Array.isArray(v) && v.length > 0 && typeof v[0] === "object" ? (
                <ul className="space-y-0.5">
                  {v.map((x, i) => (
                    <li key={i}>{plain(x)}</li>
                  ))}
                </ul>
              ) : (
                plain(v)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
